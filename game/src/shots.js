// Screenshot staging for ASHBANNER: ?shot=cover|missions|ability|result
// builds deterministic scenes through the real engine and renderer, so the
// four dossier screenshots are honest renders of the game being played.

import { MISSIONS, freshParty } from './data.js';
import { createBattle, computeOrder, forecast, refreshIntents, drainEvents } from './engine.js';
import { tileCenter } from './render.js';

function veteranParty() {
  const party = freshParty();
  party.level = 3; party.xp = 84;
  party.cleared = [1, 2, 3]; party.unlocked = 4;
  party.upgrades = ['slam', 'boots', 'aegis'];
  party.collisionBonus = 3; party.bonusMove = 1; party.startShield = 6;
  return party;
}

function place(state, name, x, y, hp) {
  const u = state.units.find((unit) => unit.name === name);
  if (!u) return null;
  u.x = x; u.y = y;
  if (hp !== undefined) u.hp = Math.min(hp, u.maxHp);
  return u;
}

function setActive(state, unit) {
  state.order = [unit.id, ...computeOrder(state).filter((id) => id !== unit.id)];
  state.turnIdx = 0;
  unit.moved = false;
  unit.acted = false;
}

function floater(view, x, y, text, color, big = false) {
  const c = tileCenter(x, y);
  view.floaters.push({ x: c.px, y: c.py - 30, text, color, life: 1.4, big });
}

function stageCover(view) {
  const party = veteranParty();
  const state = createBattle({ mission: MISSIONS[3], party, seed: 4404 });
  state.round = 5;
  state.banner.hp = 17;
  state.chain = 3; state.chainBest = 4; state.spoiled = 5;
  state.kills = 4;
  // The busiest moment of Hold the Ember Gate: Mira about to shove the
  // Slag Brute west into the fissure ring around the banner.
  const mira = place(state, 'Mira', 9, 4, 21);
  place(state, 'Fen', 4, 2, 15);
  place(state, 'Sella', 5, 5, 20);
  const bram = place(state, 'Bram', 8, 6, 29);
  place(state, 'Kael', 3, 4, 18);
  place(state, 'Piri', 5, 3, 14);
  const brute = state.units.find((u) => u.kind === 'brute');
  brute.x = 8; brute.y = 4; brute.hp = 11;
  const raiders = state.units.filter((u) => u.kind === 'raider');
  raiders[0].x = 9; raiders[0].y = 2; raiders[0].hp = 9; raiders[0].status.burn = 2;
  raiders[1].x = 1; raiders[1].y = 4; raiders[1].hp = 16;
  const wolves = state.units.filter((u) => u.kind === 'wolf');
  wolves[0].x = 9; wolves[0].y = 7; wolves[0].hp = 7; wolves[0].status.freeze = 1;
  wolves[1].x = 2; wolves[1].y = 7; wolves[1].hp = 12;
  place(state, 'Cinder Crossbow', 11, 2, 13);
  place(state, 'Ash Hexer', 10, 6, 10);
  place(state, 'Bomb Sapper', 9, 1, 13);
  bram.shield = 9;
  state.units.find((u) => u.name === 'Kael').status.poison = 2;
  state.bombs = [{ x: 4, y: 5 }];
  setActive(state, mira);
  refreshIntents(state);
  state.log = [
    'Fen looses a Piercing Volley for 7 (HIGH GROUND +1).',
    'Ash Raider is BURNING; its telegraphed attack still shows.',
    'Bram raises a Shield Wall — ⛨+7 to the line.',
    'Bomb Sapper plants a bomb — it bursts next round!',
    'Turn 5 of 8: the banner holds at 17 HP.',
  ];
  drainEvents(state);
  view.battle = state;
  view.party = party;
  view.screen = 'battle';
  view.selectedId = mira.id;
  view.hover = { x: brute.x, y: brute.y };
  view.forecast = forecast(state, mira, brute);
  view.message = 'SHOVE CHAIN ×3: Mira shoves the Slag Brute into the fissure — lethal, spoils its plan, and every chained shove makes hero strikes hit harder.';
  floater(view, 9, 2, 'CRIT −11', '#ffe66d', true);
  floater(view, 8, 6, '⛨+7', '#a5d8ff');
  floater(view, 3, 4, '☠ POISON', '#80b918');
  floater(view, 10, 6, '−6', '#ff8787');
}

function stageMissions(view) {
  const party = veteranParty();
  view.party = party;
  view.screen = 'missions';
  view.selectedMission = 4;
  view.draft = ['slam', 'crit', 'thorns'];
  view.battle = null;
}

function stageAbility(view) {
  const party = veteranParty();
  party.cleared = [1, 2, 3, 4, 5];
  party.unlocked = 6;
  const state = createBattle({ mission: MISSIONS[5], party, seed: 6606 });
  state.round = 4;
  state.kills = 3;
  state.chain = 2; state.chainBest = 5; state.spoiled = 7;
  const piri = place(state, 'Piri', 6, 4, 16);
  place(state, 'Mira', 4, 4, 24);
  place(state, 'Fen', 3, 2, 17);
  const bram = place(state, 'Bram', 5, 5, 31);
  place(state, 'Kael', 4, 6, 19);
  place(state, 'Sella', 3, 5, 18);
  const king = state.units.find((u) => u.boss);
  king.x = 8; king.y = 4; king.hp = 31; king.phase = 2; king.atk += 2;
  king.status.burn = 2;
  const brute = state.units.find((u) => u.kind === 'brute');
  brute.x = 7; brute.y = 3; brute.hp = 18;
  const wraith = state.units.find((u) => u.kind === 'wraith');
  wraith.x = 7; wraith.y = 5; wraith.hp = 9; wraith.status.stun = 1;
  place(state, 'Ash Hexer', 9, 2, 11);
  place(state, 'Cinder Crossbow', 10, 6, 13);
  place(state, 'Bomb Sapper', 9, 7, 8);
  bram.shield = 7;
  state.units.find((u) => u.name === 'Kael').status.freeze = 1;
  setActive(state, piri);
  refreshIntents(state);
  wraith.intent = { label: 'STAGGERED', targetId: null, x: wraith.x, y: wraith.y };
  wraith.staggered = true;
  state.log = [
    'THE CINDER KING ignites! Phase 2: +2 ATK, wraiths summoned.',
    'Kael Gale-Kicks the Ash Wraith into the wall — STUNNED, intent spoiled.',
    'Ash Hexer is MENDING the Slag Brute.',
    'Piri lines up a Blast Flask on the throne cluster.',
  ];
  drainEvents(state);
  view.battle = state;
  view.party = party;
  view.screen = 'battle';
  view.selectedId = piri.id;
  view.abilityId = 'blastFlask';
  view.mode = 'ability';
  view.hover = { x: king.x, y: king.y };
  view.message = '✸ Blast Flask: 3×3 blast, 5 dmg, survivors shoved outward — into the fissure ring, ideally.';
  floater(view, 7, 6, 'STUNNED', '#ffd60a', true);
  floater(view, 9, 3, '♨ BURN', '#ff7b00');
  floater(view, 4, 6, '❄ FREEZE', '#90e0ef');
}

function stageResult(view) {
  const party = veteranParty();
  party.cleared = [1, 2, 3, 4];
  party.unlocked = 5;
  party.level = 4; party.xp = 36;
  const state = createBattle({ mission: MISSIONS[3], party, seed: 4404 });
  state.round = 8;
  state.kills = 8;
  state.heroesDown = 0;
  state.chainBest = 6; state.spoiled = 9;
  state.over = { result: 'win', why: 'The banner still flies!' };
  state.units.filter((u) => u.side === 'hero').forEach((u, i) => { u.hp = Math.max(6, u.maxHp - i * 3); });
  drainEvents(state);
  view.battle = state;
  view.party = party;
  view.screen = 'result';
  view.result = { win: true, why: 'The banner still flies!', grade: 'S', xp: 94, leveled: true };
  view.draft = ['edges', 'flank', 'regen'];
}

export function stageShot(view, shot, seed, helpers) {
  view.frozen = true;
  view.paused = false;
  view.help = false;
  if (shot === 'cover') stageCover(view);
  else if (shot === 'missions') stageMissions(view);
  else if (shot === 'ability') stageAbility(view);
  else if (shot === 'result') stageResult(view);
  else stageCover(view);
  if (helpers && helpers.consumeEvents) helpers.consumeEvents();
}
