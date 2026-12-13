// ASHBANNER entry point: screen state machine, campaign persistence,
// enemy-turn pacing, and turning engine events into particles, floating
// damage numbers, screen shake and synth sounds.

import { MISSIONS, ABILITIES, freshParty } from './data.js';
import {
  createBattle, createSkirmish, currentUnit, startActivation, endActivation,
  doMove, doAttack, doAbility, forecast, unitAt, dist, drainEvents,
  draftChoices, applyUpgrade, awardXp, gradeBattle, alive, runEnemyTurn,
} from './engine.js';
import { drawGame, tileCenter, VIEW_W, VIEW_H } from './render.js';
import { attachInput } from './input.js';
import { sfx, setMuted, isMuted } from './audio.js';
import { stageShot } from './shots.js';

const SAVE_KEY = 'ashbanner-party-v1';
const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function loadParty() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return { ...freshParty(), ...JSON.parse(raw) };
  } catch (err) { /* private mode: play unsaved */ }
  return freshParty();
}
function saveParty() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(view.party)); } catch (err) { /* unsaved */ }
}

const view = {
  screen: 'menu', party: loadParty(), battle: null, result: null, draft: null,
  selectedMission: 1, selectedId: null, hover: null, mouse: null,
  mode: 'move', abilityId: null, forecast: null, undo: null, message: '',
  buttons: [], floaters: [], particles: [], strikes: [], shake: 0,
  bannerText: '', bannerLife: 0, paused: false, help: false, muted: false,
  frozen: false, enemyTimer: 0, resultTimer: 0, wave: 1, seed: 1,
};
view.selectedMission = Math.min(view.party.unlocked, 6);

function announce(text) { if (statusEl) statusEl.textContent = text; }

function spawnParticles(x, y, color, count = 14, speed = 130) {
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.9);
    view.particles.push({
      x, y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - 50,
      life: 0.55 + Math.random() * 0.5, size: 2 + Math.random() * 3.4, color,
    });
  }
}

function consumeEvents() {
  if (!view.battle) return;
  for (const ev of drainEvents(view.battle)) {
    if (ev.type === 'damage') {
      const c = tileCenter(ev.x, ev.y);
      view.floaters.push({ x: c.px, y: c.py - 26, text: (ev.label ? ev.label + ' ' : '') + '−' + ev.amount, color: ev.label === 'CRIT' ? '#ffe66d' : '#ff8787', life: 1.25, big: ev.label === 'CRIT' || ev.amount >= 9 });
      spawnParticles(c.px, c.py, '#ff9f43', 10);
      view.shake = Math.max(view.shake, ev.amount >= 9 ? 9 : 4.5);
    } else if (ev.type === 'float') {
      const c = tileCenter(ev.x, ev.y);
      view.floaters.push({ x: c.px, y: c.py - 30, text: ev.text, color: ev.color, life: 1.2, big: ev.text === 'STUNNED' });
    } else if (ev.type === 'strike') {
      const a = tileCenter(ev.fromX, ev.fromY), b = tileCenter(ev.x, ev.y);
      view.strikes.push({ x1: a.px, y1: a.py - 14, x2: b.px, y2: b.py - 14, life: 0.32, crit: ev.crit });
      sfx.strike(ev.crit);
    } else if (ev.type === 'miss') {
      sfx.miss();
    } else if (ev.type === 'push') {
      const c = tileCenter(ev.x, ev.y);
      spawnParticles(c.px, c.py + 12, '#ced4da', 12, 90);
      sfx.push();
    } else if (ev.type === 'blast') {
      const c = tileCenter(ev.x, ev.y);
      spawnParticles(c.px, c.py, '#ffb703', 42, 240);
      spawnParticles(c.px, c.py, '#ff5400', 26, 170);
      view.shake = Math.max(view.shake, 13);
      sfx.blast();
    } else if (ev.type === 'death') {
      const c = tileCenter(ev.x, ev.y);
      spawnParticles(c.px, c.py, '#e9ecef', 30, 160);
      view.floaters.push({ x: c.px, y: c.py - 34, text: '☠ ' + ev.name, color: '#ffffff', life: 1.5, big: true });
      sfx.death();
    } else if (ev.type === 'move') {
      sfx.move();
    } else if (ev.type === 'banner') {
      view.bannerText = ev.text;
      view.bannerLife = 1.8;
    }
  }
}

function beginBattle(state) {
  view.battle = state;
  view.screen = 'battle';
  view.result = null;
  view.draft = null;
  view.abilityId = null;
  view.forecast = null;
  view.undo = null;
  view.message = state.mission.story;
  view.floaters = []; view.particles = []; view.strikes = [];
  view.enemyTimer = 0; view.resultTimer = 0;
  const active = currentUnit(state);
  if (active) {
    startActivation(state, active);
    view.selectedId = active.id;
  }
  consumeEvents();
  announce(state.mission.name + '. ' + state.mission.goalText);
}

function startMission(id) {
  const mission = MISSIONS.find((m) => m.id === id);
  view.seed = id * 100003 + view.party.cleared.length * 977 + view.party.level * 131;
  beginBattle(createBattle({ mission, party: view.party, seed: view.seed }));
  sfx.rally();
}
function startSkirmish() {
  view.seed = Math.floor(Math.random() * 900000) + 1000;
  beginBattle(createSkirmish({ party: view.party, seed: view.seed, mode: 'skirmish' }));
  sfx.rally();
}
function startEndless(wave = 1) {
  view.wave = wave;
  view.seed = 555000 + wave * 7919;
  beginBattle(createSkirmish({ party: view.party, seed: view.seed, mode: 'endless', wave }));
  sfx.rally();
}

function finishBattleIfOver() {
  const state = view.battle;
  if (!state || !state.over || view.result) return;
  const win = state.over.result === 'win';
  const xp = win ? state.xpEarned : Math.floor(state.xpEarned / 3);
  const leveled = awardXp(view.party, xp);
  if (win && state.mode === 'campaign') {
    if (!view.party.cleared.includes(state.mission.id)) view.party.cleared.push(state.mission.id);
    view.party.unlocked = Math.max(view.party.unlocked, Math.min(6, state.mission.id + 1));
    view.selectedMission = Math.min(6, state.mission.id + 1);
  }
  view.result = { win, why: state.over.why, grade: gradeBattle(state), xp, leveled };
  view.draft = win ? draftChoices(state) : null;
  saveParty();
  if (win) sfx.victory(); else sfx.defeat();
  announce((win ? 'Victory. ' : 'Defeat. ') + state.over.why);
}

function afterAction() {
  consumeEvents();
  view.forecast = null;
  const state = view.battle;
  if (!state) return;
  if (state.over) { view.resultTimer = 1.15; return; }
  const active = currentUnit(state);
  if (active) view.selectedId = active.id;
}

function endTurn() {
  const state = view.battle;
  if (!state || state.over) return;
  view.abilityId = null;
  view.undo = null;
  endActivation(state);
  sfx.turn();
  afterAction();
}

function chooseAbility(id) {
  const state = view.battle;
  const active = state && currentUnit(state);
  if (!active || active.side !== 'hero' || active.acted) return;
  const ab = ABILITIES[id];
  if ((active.cds[id] || 0) > 0) { view.message = ab.name + ' is cooling down (' + active.cds[id] + ' turns).'; return; }
  if (ab.kind === 'shield' || ab.kind === 'rally') {
    doAbility(state, active, id, active.x, active.y);
    if (ab.kind === 'shield') sfx.shield(); else sfx.rally();
    view.message = active.name + ' uses ' + ab.name + '.';
    afterAction();
    return;
  }
  view.abilityId = view.abilityId === id ? null : id;
  view.mode = view.abilityId ? 'ability' : 'move';
  view.message = view.abilityId ? ab.icon + ' ' + ab.name + ': ' + ab.desc + ' Click a target.' : '';
  sfx.select();
}

function boardClick(tile) {
  const state = view.battle;
  if (!state || state.over || view.paused || view.help) return;
  const active = currentUnit(state);
  if (!active || active.side !== 'hero') return;
  const target = unitAt(state, tile.x, tile.y);
  if (view.abilityId) {
    const ab = ABILITIES[view.abilityId];
    const ok = doAbility(state, active, view.abilityId, tile.x, tile.y);
    if (ok) {
      view.message = active.name + ' uses ' + ab.name + '.';
      view.abilityId = null; view.mode = 'move'; view.undo = null;
      if (ab.kind === 'heal') sfx.heal();
      afterAction();
    } else {
      view.message = ab.name + ' cannot target there — range ' + (ab.range || '—') + '. ' + ab.desc;
      sfx.miss();
    }
    return;
  }
  if (target && target.side === 'enemy') {
    if (!active.acted && dist(active, target) <= active.range) {
      const result = doAttack(state, active, target);
      view.message = result.hit ? active.name + ' strikes ' + target.name + '.' : active.name + ' misses — ' + result.forecast.hit + '% to hit.';
      view.undo = null;
      afterAction();
    } else {
      view.selectedId = target.id;
      view.message = target.name + ' — ' + (target.intent ? 'intent: ' + target.intent.label : '') + '. ' + (active.acted ? 'Your action is spent.' : 'Out of strike range; move closer or use an ability.');
      sfx.select();
    }
    return;
  }
  if (target && target.side === 'hero') {
    view.selectedId = target.id;
    view.message = target.name + ' · ' + target.title + ' — HP ' + target.hp + '/' + target.maxHp + '.';
    sfx.select();
    return;
  }
  if (!active.moved) {
    const before = { x: active.x, y: active.y };
    if (doMove(state, active, tile.x, tile.y)) {
      view.undo = { unitId: active.id, ...before };
      view.selectedId = active.id;
      view.message = active.name + ' moves. ' + (active.acted ? 'End the turn when ready.' : 'Now strike a red foe or use an ability — U undoes the move.');
      afterAction();
      return;
    }
  }
  view.message = active.moved ? active.name + ' has already moved this turn.' : 'That tile is out of reach — blue tiles are legal moves.';
}

function buttonClick(id) {
  sfx.click();
  if (id === 'campaign') { view.screen = 'missions'; view.paused = false; view.help = false; }
  else if (id === 'menu') view.screen = 'menu';
  else if (id === 'skirmish') startSkirmish();
  else if (id === 'endless') startEndless(1);
  else if (id === 'help') view.help = true;
  else if (id === 'closehelp') view.help = false;
  else if (id === 'pause') view.paused = true;
  else if (id === 'resume') view.paused = false;
  else if (id === 'mute') { view.muted = !view.muted; setMuted(view.muted); }
  else if (id === 'reset') { view.party = freshParty(); view.draft = null; view.selectedMission = 1; saveParty(); view.message = 'Campaign reset.'; }
  else if (id === 'wait' || id === 'endturn') endTurn();
  else if (id === 'undo') undoMove();
  else if (id === 'retry') {
    const state = view.battle;
    if (state && state.mode === 'endless' && view.result && view.result.win) startEndless(view.wave + 1);
    else if (state && state.mode === 'skirmish') startSkirmish();
    else if (state) startMission(state.mission.id);
  } else if (id.startsWith('mission:')) {
    view.selectedMission = Number(id.slice(8));
  } else if (id.startsWith('start:')) {
    startMission(Number(id.slice(6)));
  } else if (id.startsWith('ability:')) {
    chooseAbility(id.slice(8));
  } else if (id.startsWith('draft:')) {
    const upgradeId = id.slice(6);
    if (applyUpgrade(view.party, upgradeId)) {
      view.draft = null;
      saveParty();
      sfx.heal();
      if (view.screen === 'result') view.screen = 'missions';
    }
  }
}

function undoMove() {
  const state = view.battle;
  if (!state || !view.undo) return;
  const active = currentUnit(state);
  if (!active || active.id !== view.undo.unitId || active.acted) {
    view.message = 'Too late to undo — the action is spent.';
    return;
  }
  active.x = view.undo.x; active.y = view.undo.y; active.moved = false;
  view.undo = null;
  view.message = active.name + ' steps back. Choose another tile.';
  sfx.select();
}

function updateHover(tile) {
  view.hover = tile;
  view.forecast = null;
  const state = view.battle;
  if (!state || view.screen !== 'battle' || !tile || state.over) return;
  const active = currentUnit(state);
  if (!active || active.side !== 'hero' || active.acted) return;
  const target = unitAt(state, tile.x, tile.y);
  if (!target || target.side !== 'enemy') return;
  if (view.abilityId) {
    const ab = ABILITIES[view.abilityId];
    if (ab.kind === 'shove' && dist(active, target) <= ab.range) {
      view.forecast = forecast(state, active, target, view.abilityId);
    }
  } else if (dist(active, target) <= active.range) {
    view.forecast = forecast(state, active, target);
  }
}

attachInput(canvas, {
  onHover(point, tile) {
    view.mouse = point;
    if (!view.frozen) updateHover(tile);
  },
  onClick(point, tile) {
    view.mouse = point;
    if (view.frozen) return;
    const btn = view.buttons.find((b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h);
    if (btn) { buttonClick(btn.id); return; }
    if (view.screen === 'battle' && tile) boardClick(tile);
  },
  onCancel() {
    view.abilityId = null; view.mode = 'move'; view.forecast = null;
    view.message = 'Cancelled.';
  },
  onKey(key) {
    if (view.frozen) return;
    const state = view.battle;
    if (key === 'm' || key === 'M') { view.muted = !view.muted; setMuted(view.muted); return; }
    if (key === 'p' || key === 'P') { if (view.screen === 'battle') view.paused = !view.paused; return; }
    if (key === 'Escape') {
      if (view.help) view.help = false;
      else if (view.paused) view.paused = false;
      else { view.abilityId = null; view.mode = 'move'; view.forecast = null; }
      return;
    }
    if (view.screen !== 'battle' || !state || view.paused || view.help) return;
    const active = currentUnit(state);
    if (key === 'Tab') {
      const heroes = alive(state, 'hero');
      const idx = heroes.findIndex((h) => h.id === view.selectedId);
      const next = heroes[(idx + 1) % heroes.length];
      if (next) { view.selectedId = next.id; view.message = next.name + ' · ' + next.title + ' — HP ' + next.hp + '/' + next.maxHp + (active && active.id === next.id ? ' ★ to act' : ''); }
      sfx.select();
    } else if (key === '1' || key === '2') {
      if (active && active.side === 'hero') chooseAbility(active.abilities[Number(key) - 1]);
    } else if (key === ' ' || key === 'e' || key === 'E') {
      if (active && active.side === 'hero') endTurn();
    } else if (key === 'u' || key === 'U') {
      undoMove();
    } else if (key === 'Enter' && view.forecast) {
      boardClick({ x: view.forecast.defender.x, y: view.forecast.defender.y });
    }
  },
});

// Enemy activations resolve one at a time so the player can read them.
function tickBattle(dt) {
  const state = view.battle;
  if (!state || view.screen !== 'battle' || view.paused || view.help || view.frozen) return;
  if (state.over) {
    if (view.resultTimer > 0) {
      view.resultTimer -= dt;
      if (view.resultTimer <= 0) { finishBattleIfOver(); view.screen = 'result'; }
    }
    return;
  }
  const active = currentUnit(state);
  if (!active) return;
  if (active.side === 'enemy') {
    view.enemyTimer += dt;
    if (view.enemyTimer > 0.72) {
      view.enemyTimer = 0;
      view.selectedId = active.id;
      runEnemyTurn(state, active);
      view.message = state.log[0] || '';
      endActivation(state);
      afterAction();
    }
  } else {
    view.enemyTimer = 0;
  }
}

function tickFx(dt) {
  for (const f of view.floaters) { f.y -= 34 * dt; f.life -= dt; }
  view.floaters = view.floaters.filter((f) => f.life > 0);
  for (const p of view.particles) {
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.life -= dt;
  }
  view.particles = view.particles.filter((p) => p.life > 0);
  for (const s of view.strikes) s.life -= dt;
  view.strikes = view.strikes.filter((s) => s.life > 0);
  view.shake = Math.max(0, view.shake - dt * 26);
  view.bannerLife = Math.max(0, view.bannerLife - dt);
}

// Screenshot staging: ?shot=cover|missions|ability|result builds a real,
// deterministic scene through the same engine and renderer.
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(view, shot, Number(params.get('seed') || 1), { beginBattle, consumeEvents });

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  tickBattle(dt);
  if (!view.frozen) tickFx(dt);
  drawGame(ctx, view, view.frozen ? 1.25 : now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce('ASHBANNER — tactics of the falling ember. Campaign, skirmish or endless waves.');
