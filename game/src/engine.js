// ASHBANNER battle engine: grid movement, push-and-position combat,
// telegraphed enemy intents, interleaved initiative, objectives and AI.
// Pure logic with no DOM, so the self-test and the greedy bot can play it
// headlessly exactly as the browser does.

import { GRID_W, GRID_H, TERRAIN, ABILITIES, HEROES, ENEMIES, MISSIONS, UPGRADES, freshParty } from './data.js';
import { makeRng } from './rng.js';

export const key = (x, y) => x + ',' + y;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

let nextUnitId = 1;

export function terrainAt(state, x, y) {
  if (!inGrid(x, y)) return TERRAIN['#'];
  return TERRAIN[state.map[y][x]] || TERRAIN['.'];
}
export function tileChar(state, x, y) { return inGrid(x, y) ? state.map[y][x] : '#'; }
export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}
export function alive(state, side) {
  return state.units.filter((u) => u.hp > 0 && (!side || u.side === side));
}
export function isHero(u) { return u.side === 'hero'; }
export function foesOf(state, u) { return alive(state, u.side === 'hero' ? 'enemy' : 'hero'); }
export function alliesOf(state, u) { return alive(state, u.side).filter((a) => a.id !== u.id); }

function makeHero(def, x, y, party) {
  const ranged = def.range > 1;
  return {
    id: nextUnitId++, kind: def.id, side: 'hero', name: def.name, title: def.title,
    glyph: def.glyph, color: def.color, accent: def.accent,
    x, y, maxHp: def.hp + party.bonusHp + (party.level - 1) * 2,
    hp: def.hp + party.bonusHp + (party.level - 1) * 2,
    atk: def.atk + party.bonusAtk, move: def.move + party.bonusMove,
    range: def.range + (ranged ? party.rangeBonus : 0), speed: def.speed,
    push: def.push, abilities: def.abilities.slice(), cds: {},
    status: {}, shield: party.startShield, moved: false, acted: false,
    rallyAtk: 0, rallyMove: 0, intent: null, ai: 'hero', boss: false, phase: 1,
  };
}

function makeEnemy(kind, x, y, scale = 0) {
  const def = ENEMIES[kind];
  return {
    id: nextUnitId++, kind, side: 'enemy', name: def.name, title: def.blurb,
    glyph: def.glyph, color: def.color, accent: '#ffd6a5',
    x, y, maxHp: def.hp + scale * 3, hp: def.hp + scale * 3,
    atk: def.atk + Math.floor(scale / 2), move: def.move, range: def.range,
    speed: def.speed, push: def.push, abilities: [], cds: {},
    status: {}, shield: 0, moved: false, acted: false,
    rallyAtk: 0, rallyMove: 0, intent: null, ai: def.ai, boss: !!def.boss, phase: 1,
  };
}

// A battle state. mode: 'campaign' | 'skirmish' | 'endless'.
export function createBattle({ mission = MISSIONS[0], party = freshParty(), seed = 1, mode = 'campaign', wave = 1 } = {}) {
  const rng = makeRng(seed);
  const state = {
    mission, party, mode, wave, seed, rng,
    map: mission.map.slice(), units: [], round: 1, order: [], turnIdx: 0,
    over: null, log: [], events: [], bombs: [], kills: 0, heroesDown: 0,
    banner: mission.banner ? { x: mission.banner[0], y: mission.banner[1], hp: 24, maxHp: 24 } : null,
    pilgrim: null, xpEarned: 0, startedRound: 1, chain: 0, chainBest: 0, spoiled: 0,
  };
  HEROES.forEach((def, i) => {
    const [x, y] = mission.heroes[i] || [1, 1 + i];
    state.units.push(makeHero(def, x, y, party));
  });
  for (const [kind, x, y] of mission.enemies) state.units.push(makeEnemy(kind, x, y, mode === 'endless' ? wave - 1 : 0));
  if (mission.pilgrim) {
    const p = makeHero({ id: 'pilgrim', name: 'Old Tam', title: 'Pilgrim', hp: 16, atk: 0, move: 3, range: 1, speed: 2, push: 0, color: '#e9c46a', accent: '#fff3b0', glyph: '♙', abilities: [] }, mission.pilgrim[0], mission.pilgrim[1], freshParty());
    p.side = 'hero'; p.pilgrim = true; p.ai = 'pilgrim';
    state.units.push(p); state.pilgrim = p;
  }
  beginRound(state, true);
  refreshIntents(state);
  return state;
}

// Seeded skirmish / endless arena: scatter terrain, keep spawns clear.
export function createSkirmish({ party = freshParty(), seed = 7, mode = 'skirmish', wave = 1 } = {}) {
  const rng = makeRng(seed * 7919 + wave);
  const grid = Array.from({ length: GRID_H }, () => Array(GRID_W).fill('.'));
  const scatter = (ch, n) => {
    for (let i = 0; i < n; i++) {
      const x = rng.int(2, 9), y = rng.int(0, GRID_H - 1);
      if (grid[y][x] === '.') grid[y][x] = ch;
    }
  };
  scatter('F', 7); scatter('H', 4); scatter('E', 4); scatter('R', 3); scatter('#', 3);
  for (let y = 0; y < GRID_H; y++) if (rng.chance(0.55)) grid[y][6] = '~';
  grid[4][6] = 'B'; grid[1][6] = 'B';
  const kinds = ['raider', 'crossbow', 'wolf', 'hexer', 'sapper', 'wraith', 'brute', 'lancer', 'cultist', 'mortar', 'stalker'];
  const count = mode === 'endless' ? 5 + wave : 7;
  const enemies = [];
  for (let i = 0; i < count; i++) {
    const kind = wave >= 3 && i === 0 && mode === 'endless' ? 'brute' : kinds[rng.int(0, kinds.length - 1)];
    enemies.push([kind, rng.int(8, 11), rng.int(0, GRID_H - 1)]);
  }
  const mission = {
    id: 0, name: mode === 'endless' ? 'Endless Ashfall — Wave ' + wave : 'Skirmish of the Ford',
    place: 'Seed ' + seed, objective: 'rout', rounds: 0,
    story: 'A seeded arena. The fissures do not care whose side you are on.',
    goalText: mode === 'endless' ? 'Clear wave ' + wave : 'Rout every foe',
    map: grid.map((r) => r.join('')),
    heroes: [[1, 4], [2, 3], [1, 6], [2, 5], [3, 4], [1, 2]],
    enemies,
  };
  // Clear terrain under spawns so nobody starts in a river or a wall.
  for (const [x, y] of [...mission.heroes, ...enemies.map((e) => [e[1], e[2]])]) {
    const row = mission.map[y].split(''); row[x] = '.'; mission.map[y] = row.join('');
  }
  return createBattle({ mission, party, seed, mode, wave });
}

export function log(state, text) {
  state.log.unshift(text);
  if (state.log.length > 40) state.log.pop();
}
function event(state, ev) { state.events.push(ev); }
export function drainEvents(state) { const e = state.events; state.events = []; return e; }

// ---- initiative -------------------------------------------------------
// Speed-ordered interleaved turns: fast wolves and duelists act before
// brutes, whichever side they are on. The strip in the HUD shows this.
export function computeOrder(state) {
  return alive(state)
    .filter((u) => !u.pilgrim)
    .sort((a, b) => b.speed - a.speed || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
}

export function beginRound(state, first = false) {
  if (!first) { state.round++; state.chain = 0; }
  for (const u of state.units) {
    u.moved = false; u.acted = false; u.rallyAtk = 0; u.rallyMove = 0;
  }
  state.order = computeOrder(state);
  state.turnIdx = 0;
  // Sapper bombs burst at the top of the round.
  for (const bomb of state.bombs.splice(0)) explodeBomb(state, bomb);
  // Ashfall reinforcements crawl in from the east edge.
  const re = state.mission.reinforcements;
  if (!first && re && re[state.round - 2]) {
    re[state.round - 2].forEach((kind, i) => {
      const spot = findSpawn(state, 11, 1 + i * 6);
      if (spot) { state.units.push(makeEnemy(kind, spot.x, spot.y)); log(state, ENEMIES[kind].name + ' crawls in from the ash!'); }
    });
    state.order = computeOrder(state);
  }
  checkObjective(state);
}

function findSpawn(state, nearX, nearY) {
  for (let r = 0; r < 6; r++) {
    for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
      if (Math.abs(x - nearX) + Math.abs(y - nearY) === r && !unitAt(state, x, y) && terrainAt(state, x, y).cost < 90) return { x, y };
    }
  }
  return null;
}

export function currentUnit(state) {
  while (state.turnIdx < state.order.length) {
    const u = state.units.find((x) => x.id === state.order[state.turnIdx]);
    if (u && u.hp > 0) return u;
    state.turnIdx++;
  }
  return null;
}

// ---- movement ---------------------------------------------------------
export function movePoints(u) {
  let m = u.move + (u.rallyMove || 0);
  if (u.status.freeze) m = Math.max(1, Math.floor(m / 2));
  return m;
}

// Dijkstra over terrain costs; occupied tiles block, allies can be passed.
export function reachableTiles(state, u) {
  const budget = movePoints(u);
  const best = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, from: null }]]);
  const queue = [{ x: u.x, y: u.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of DIRS) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inGrid(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (t.cost >= 90) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.side !== u.side) continue;
      if (state.banner && state.banner.x === x && state.banner.y === y) continue;
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x, y, cost, from: key(cur.x, cur.y) });
        queue.push({ x, y, cost });
      }
    }
  }
  // Cannot end on an occupied tile (passing through allies is fine).
  for (const [k, tile] of [...best]) {
    const occ = unitAt(state, tile.x, tile.y);
    if (occ && occ.id !== u.id) best.delete(k);
  }
  return best;
}

export function pathTo(state, u, tx, ty) {
  const reach = reachableTiles(state, u);
  let node = reach.get(key(tx, ty));
  if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.from ? reach.get(node.from) : null; }
  return path;
}

export function attackTiles(state, u, range = u.range) {
  const tiles = [];
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (d >= 1 && d <= range) tiles.push({ x, y });
  }
  return tiles;
}

// ---- combat math ------------------------------------------------------
export function isFlanking(state, attacker, defender) {
  // An ally of the attacker stands on the opposite side of the defender.
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  if (!dx && !dy) return false;
  const beyond = unitAt(state, defender.x + dx, defender.y + dy);
  return !!(beyond && beyond.side === attacker.side && beyond.id !== attacker.id);
}

export function damageCalc(state, attacker, defender, baseDmg, opts = {}) {
  const notes = [];
  let dmg = baseDmg + (attacker.rallyAtk || 0);
  const ranged = dist(attacker, defender) > 1;
  if (isFlanking(state, attacker, defender)) {
    const bonus = 2 + (attacker.side === 'hero' ? state.party.flankBonus : 0);
    dmg += bonus; notes.push('FLANK +' + bonus);
  }
  if (terrainAt(state, attacker.x, attacker.y).high) { dmg += 1; notes.push('HIGH GROUND +1'); }
  if (attacker.side === 'hero' && state.chain > 0) {
    const bonus = Math.min(4, state.chain);
    dmg += bonus; notes.push('SHOVE CHAIN ×' + state.chain + ' +' + bonus);
  }
  if (attacker.side === 'hero' && state.party.allyBonus && alliesOf(state, attacker).some((a) => dist(a, attacker) === 1)) {
    dmg += state.party.allyBonus; notes.push('BANNER +1');
  }
  let cover = 0;
  if (ranged) {
    cover = terrainAt(state, defender.x, defender.y).cover || 0;
    if (cover) { dmg -= cover; notes.push('COVER −' + cover); }
  }
  dmg = Math.max(1, dmg);
  let hit = 92;
  if (ranged) hit -= (dist(attacker, defender) - 1) * 6;
  if (cover) hit -= cover * 7;
  if (terrainAt(state, attacker.x, attacker.y).high) hit += 8;
  if (isFlanking(state, attacker, defender)) hit += 10;
  hit = Math.max(35, Math.min(100, hit));
  const crit = 0.10 + (attacker.side === 'hero' ? state.party.critBonus : 0) + (isFlanking(state, attacker, defender) ? 0.15 : 0);
  return { dmg, hit, crit, notes, ranged };
}

// Where a shove would send the target, and what it would cost them.
export function pushPreview(state, attacker, defender, pushTiles) {
  if (!pushTiles) return null;
  const dx = Math.sign(defender.x - attacker.x), dy = Math.sign(defender.y - attacker.y);
  if (!dx && !dy) return null;
  // Prefer the dominant axis so diagonal shoves read clearly.
  const step = Math.abs(defender.x - attacker.x) >= Math.abs(defender.y - attacker.y) ? [dx || 1, 0] : [0, dy || 1];
  let x = defender.x, y = defender.y, moved = 0, collision = null, hazard = null;
  for (let i = 0; i < pushTiles; i++) {
    const nx = x + step[0], ny = y + step[1];
    if (!inGrid(nx, ny)) { collision = 'the edge of the field'; break; }
    const t = terrainAt(state, nx, ny);
    const occ = unitAt(state, nx, ny);
    if (t.solid) { collision = 'a basalt wall'; break; }
    if (occ) { collision = occ.name; break; }
    if (state.banner && state.banner.x === nx && state.banner.y === ny) { collision = 'the banner'; break; }
    x = nx; y = ny; moved++;
    if (t.hazard) { hazard = t; break; }
  }
  const bonus = attacker.side === 'hero' ? state.party.collisionBonus : 0;
  let extra = 0, text = '';
  if (collision) { extra = 3 + bonus; text = 'slams into ' + collision + ' +' + extra; }
  else if (hazard) { extra = hazard.hazard + bonus; text = 'into ' + hazard.hazardName + ' +' + extra; }
  else if (moved) text = 'shoved ' + moved + (moved > 1 ? ' tiles' : ' tile');
  else text = 'nowhere to shove';
  return { x, y, moved, collision, hazard, extra, text, dir: step };
}

// Full forecast panel data for an attack or shove ability.
export function forecast(state, attacker, defender, abilityId = null) {
  const ab = abilityId ? ABILITIES[abilityId] : null;
  const base = ab ? ab.dmg : attacker.atk;
  const calc = damageCalc(state, attacker, defender, base);
  const push = pushPreview(state, attacker, defender, ab ? (ab.push || 0) : attacker.push);
  const total = calc.dmg + (push ? push.extra : 0);
  const kills = total >= defender.hp + defender.shield;
  let counter = null;
  if (!kills && dist(attacker, defender) <= defender.range && defender.atk > 0) {
    const c = damageCalc(state, defender, attacker, defender.atk);
    counter = { dmg: c.dmg, hit: c.hit, kills: c.dmg >= attacker.hp + attacker.shield };
  }
  return {
    attacker, defender, ability: ab, dmg: calc.dmg, hit: calc.hit,
    crit: Math.round(calc.crit * 100), notes: calc.notes, push, total, kills, counter,
    status: ab && ab.status ? ab.status : (ENEMIES[attacker.kind] && ENEMIES[attacker.kind].status) || null,
  };
}

export function applyDamage(state, target, amount, source, label) {
  if (target.hp <= 0 || amount <= 0) return 0;
  let left = amount;
  if (target.shield > 0) {
    const soaked = Math.min(target.shield, left);
    target.shield -= soaked; left -= soaked;
    if (soaked) event(state, { type: 'float', x: target.x, y: target.y, text: '⛨−' + soaked, color: '#caf0f8' });
  }
  target.hp -= left;
  event(state, { type: 'damage', x: target.x, y: target.y, amount, label: label || '' });
  if (target.hp <= 0) {
    target.hp = 0;
    event(state, { type: 'death', x: target.x, y: target.y, name: target.name });
    log(state, target.name + ' falls' + (source ? ' to ' + source.name : '') + '.');
    if (target.side === 'enemy') { state.kills++; state.xpEarned += target.boss ? 40 : 8; }
    if (target.side === 'hero' && !target.pilgrim) state.heroesDown++;
  } else if (target.boss && target.phase === 1 && target.hp <= target.maxHp / 2) {
    bossPhaseTwo(state, target);
  }
  checkObjective(state);
  return amount;
}

function bossPhaseTwo(state, boss) {
  boss.phase = 2; boss.atk += 2; boss.speed += 2;
  log(state, 'THE CINDER KING ignites! Phase 2: +2 ATK, the throne summons wraiths.');
  event(state, { type: 'banner', text: 'THE CINDER KING IGNITES' });
  for (const [dx, dy] of [[-1, 1], [1, 1]]) {
    const spot = findSpawn(state, boss.x + dx, boss.y + dy);
    if (spot) state.units.push(makeEnemy('wraith', spot.x, spot.y));
  }
  const acting = currentUnit(state);
  state.order = computeOrder(state);
  state.turnIdx = Math.max(0, acting ? state.order.indexOf(acting.id) : 0);
}

export function applyPush(state, attacker, defender, pushTiles) {
  const preview = pushPreview(state, attacker, defender, pushTiles);
  if (!preview) return null;
  if (preview.moved) {
    defender.x = preview.x; defender.y = preview.y;
    event(state, { type: 'push', unitId: defender.id, x: preview.x, y: preview.y });
  }
  if (preview.extra > 0) {
    applyDamage(state, defender, preview.extra, attacker, preview.collision ? 'SLAM' : 'HAZARD');
    if (defender.hp > 0 && state.rng.chance(0.45)) {
      defender.status.stun = 1;
      log(state, defender.name + ' is STUNNED by the impact!');
      event(state, { type: 'float', x: defender.x, y: defender.y, text: 'STUNNED', color: '#ffd60a' });
    }
  }
  // SHOVE CHAIN: every hero shove that moves, slams or spoils builds the
  // chain; hero strikes hit +1 harder per link (cap +4) until round's end.
  if (attacker.side === 'hero' && (preview.moved || preview.extra > 0 || defender.intent)) {
    state.chain++;
    state.chainBest = Math.max(state.chainBest, state.chain);
    event(state, { type: 'float', x: defender.x, y: defender.y, text: '⛓ CHAIN ×' + state.chain, color: '#ffd166' });
    log(state, 'Shove chain ×' + state.chain + ' — hero strikes hit +' + Math.min(4, state.chain) + ' until the round ends.');
  }
  // A shove spoils a telegraphed plan: the intent is cancelled outright.
  if (defender.intent) {
    state.spoiled++;
    log(state, defender.name + "'s telegraphed attack is spoiled by the shove!");
    defender.intent = null;
    defender.staggered = true;
  }
  return preview;
}

function healUnit(state, target, amount, source) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  if (healed > 0) event(state, { type: 'float', x: target.x, y: target.y, text: '+' + healed, color: '#95d5b2' });
  if (source) log(state, source.name + ' mends ' + target.name + ' for ' + healed + '.');
  return healed;
}

// ---- actions ----------------------------------------------------------
export function doMove(state, u, tx, ty) {
  const path = pathTo(state, u, tx, ty);
  if (!path || u.moved) return false;
  u.x = tx; u.y = ty; u.moved = true;
  event(state, { type: 'move', unitId: u.id, path });
  return true;
}

export function doAttack(state, attacker, defender, abilityId = null) {
  const ab = abilityId ? ABILITIES[abilityId] : null;
  const f = forecast(state, attacker, defender, abilityId);
  attacker.acted = true;
  if (ab && ab.cd) attacker.cds[abilityId] = ab.cd - (attacker.side === 'hero' ? state.party.cdBonus : 0);
  const roll = state.rng.next() * 100;
  if (roll > f.hit) {
    log(state, attacker.name + ' misses ' + defender.name + ' (' + f.hit + '% to hit' + (f.notes.length ? ', ' + f.notes.join(', ').toLowerCase() : '') + ').');
    event(state, { type: 'float', x: defender.x, y: defender.y, text: 'MISS', color: '#adb5bd' });
    event(state, { type: 'miss', x: defender.x, y: defender.y });
    return { hit: false, forecast: f };
  }
  const crit = state.rng.chance(f.crit / 100);
  const dmg = crit ? Math.ceil(f.dmg * 1.5) : f.dmg;
  log(state, attacker.name + (ab ? ' uses ' + ab.name + ' on ' : ' strikes ') + defender.name + ' for ' + dmg + (crit ? ' CRITICAL' : '') + (f.notes.length ? ' (' + f.notes.join(', ') + ')' : '') + '.');
  event(state, { type: 'strike', fromX: attacker.x, fromY: attacker.y, x: defender.x, y: defender.y, crit });
  applyDamage(state, defender, dmg, attacker, crit ? 'CRIT' : '');
  if (f.status && defender.hp > 0) {
    defender.status[f.status] = 2;
    log(state, defender.name + ' suffers ' + f.status.toUpperCase() + '.');
  }
  const pushTiles = ab ? (ab.push || 0) : attacker.push;
  if (defender.hp > 0 && pushTiles) applyPush(state, attacker, defender, pushTiles);
  if (ab && ab.selfShield) attacker.shield += ab.selfShield;
  if (defender.side === 'hero' && state.party.thorns && attacker.hp > 0 && dist(attacker, defender) === 1) {
    applyDamage(state, attacker, state.party.thorns, defender, 'THORNS');
  }
  // Counterattack if the defender still stands and can reach.
  if (defender.hp > 0 && attacker.hp > 0 && f.counter && !defender.pilgrim) {
    if (state.rng.next() * 100 <= f.counter.hit) {
      log(state, defender.name + ' counters for ' + f.counter.dmg + '.');
      event(state, { type: 'strike', fromX: defender.x, fromY: defender.y, x: attacker.x, y: attacker.y });
      applyDamage(state, attacker, f.counter.dmg, defender, 'COUNTER');
    } else {
      event(state, { type: 'float', x: attacker.x, y: attacker.y, text: 'COUNTER MISS', color: '#adb5bd' });
    }
  }
  checkObjective(state);
  return { hit: true, crit, forecast: f };
}

export function doAbility(state, u, abilityId, tx, ty) {
  const ab = ABILITIES[abilityId];
  if (!ab || u.acted || (u.cds[abilityId] || 0) > 0) return false;
  const target = unitAt(state, tx, ty);
  if (ab.kind === 'shove' || ab.kind === 'chain') {
    if (!target || target.side === u.side || dist(u, target) > ab.range) return false;
    if (ab.kind === 'shove') { doAttack(state, u, target, abilityId); return true; }
    u.acted = true; u.cds[abilityId] = ab.cd - state.party.cdBonus;
    log(state, u.name + ' unleashes ' + ab.name + '!');
    let current = target; const hitSet = new Set();
    for (let jump = 0; jump <= ab.jumps && current; jump++) {
      hitSet.add(current.id);
      event(state, { type: 'strike', fromX: u.x, fromY: u.y, x: current.x, y: current.y, crit: jump === 0 });
      applyDamage(state, current, Math.max(2, ab.dmg - jump), u, 'ϟ');
      const next = foesOf(state, u).filter((e) => !hitSet.has(e.id) && dist(e, current) <= 2)
        .sort((a, b) => dist(a, current) - dist(b, current))[0];
      current = next || null;
    }
    checkObjective(state); return true;
  }
  if (ab.kind === 'heal') {
    if (!target || target.side !== u.side || dist(u, target) > ab.range) return false;
    u.acted = true; u.cds[abilityId] = ab.cd - state.party.cdBonus;
    delete target.status.poison; delete target.status.burn;
    healUnit(state, target, ab.amount, u);
    return true;
  }
  if (ab.kind === 'swap') {
    if (!target || target.id === u.id || dist(u, target) > ab.range) return false;
    u.acted = true; u.cds[abilityId] = ab.cd - state.party.cdBonus;
    [u.x, target.x] = [target.x, u.x]; [u.y, target.y] = [target.y, u.y];
    if (target.intent) { target.intent = null; target.staggered = true; }
    log(state, u.name + ' swapsteps with ' + target.name + '!');
    event(state, { type: 'push', unitId: u.id, x: u.x, y: u.y });
    event(state, { type: 'push', unitId: target.id, x: target.x, y: target.y });
    return true;
  }
  if (ab.kind === 'blast') {
    if (dist(u, { x: tx, y: ty }) > ab.range) return false;
    u.acted = true; u.cds[abilityId] = ab.cd - state.party.cdBonus;
    log(state, u.name + ' throws a ' + ab.name + '!');
    event(state, { type: 'blast', x: tx, y: ty });
    const victims = alive(state).filter((v) => Math.abs(v.x - tx) <= 1 && Math.abs(v.y - ty) <= 1);
    for (const v of victims) {
      applyDamage(state, v, v.side === u.side ? Math.ceil(ab.dmg / 2) : ab.dmg, u, '✸');
      if (v.hp > 0 && (v.x !== tx || v.y !== ty)) {
        const fake = { x: tx, y: ty, side: u.side, name: u.name };
        applyPush(state, fake, v, 1);
      }
    }
    checkObjective(state); return true;
  }
  if (ab.kind === 'shield') {
    u.acted = true; u.cds[abilityId] = ab.cd - state.party.cdBonus;
    for (const a of [u, ...alliesOf(state, u).filter((x) => dist(x, u) <= ab.radius)]) {
      a.shield += ab.amount;
      event(state, { type: 'float', x: a.x, y: a.y, text: '⛨+' + ab.amount, color: '#caf0f8' });
    }
    log(state, u.name + ' raises a ' + ab.name + '.');
    return true;
  }
  if (ab.kind === 'rally') {
    u.acted = true; u.cds[abilityId] = ab.cd - state.party.cdBonus;
    for (const a of [u, ...alliesOf(state, u).filter((x) => dist(x, u) <= ab.radius)]) {
      a.rallyAtk += 2; a.rallyMove += 2;
      event(state, { type: 'float', x: a.x, y: a.y, text: 'RALLY +2', color: '#ffd166' });
    }
    log(state, u.name + ' rallies the ash! +2 ATK, +2 MOVE nearby.');
    return true;
  }
  if (ab.kind === 'volley') {
    const dx = Math.sign(tx - u.x), dy = Math.sign(ty - u.y);
    if ((!dx && !dy) || (dx && dy)) return false;
    u.acted = true; u.cds[abilityId] = ab.cd - state.party.cdBonus;
    log(state, u.name + ' looses a ' + ab.name + '!');
    for (let i = 1; i <= ab.range; i++) {
      const x = u.x + dx * i, y = u.y + dy * i;
      if (!inGrid(x, y) || terrainAt(state, x, y).solid) break;
      const v = unitAt(state, x, y);
      if (v && v.side !== u.side) {
        event(state, { type: 'strike', fromX: u.x, fromY: u.y, x, y });
        applyDamage(state, v, ab.dmg, u, '≫');
      }
    }
    checkObjective(state); return true;
  }
  return false;
}

function explodeBomb(state, bomb) {
  log(state, 'A sapper bomb bursts!');
  event(state, { type: 'blast', x: bomb.x, y: bomb.y });
  for (const v of alive(state).filter((u) => Math.abs(u.x - bomb.x) <= 1 && Math.abs(u.y - bomb.y) <= 1)) {
    applyDamage(state, v, 7, null, 'BOMB');
    if (v.hp > 0 && (v.x !== bomb.x || v.y !== bomb.y)) applyPush(state, { x: bomb.x, y: bomb.y, side: 'enemy', name: 'the bomb' }, v, 1);
  }
  checkObjective(state);
}

// ---- turn flow --------------------------------------------------------
export function startActivation(state, u) {
  if (state.activationFor === u.id + ':' + state.round + ':' + state.turnIdx) return;
  state.activationFor = u.id + ':' + state.round + ':' + state.turnIdx;
  // Terrain and status ticks at the top of a unit's own turn.
  const t = terrainAt(state, u.x, u.y);
  if (t.hazard && t.hazardName === 'the fissure') applyDamage(state, u, 3, null, 'FISSURE');
  if (u.status.burn) { applyDamage(state, u, 2, null, 'BURN'); u.status.burn--; if (!u.status.burn) delete u.status.burn; }
  if (u.status.poison) { applyDamage(state, u, 2, null, 'POISON'); u.status.poison--; if (!u.status.poison) delete u.status.poison; }
  if (u.status.freeze) { u.status.freeze--; if (!u.status.freeze) delete u.status.freeze; }
  const nearRuin = t.heal || DIRS.some(([dx, dy]) => terrainAt(state, u.x + dx, u.y + dy).heal);
  if (nearRuin && u.hp > 0) healUnit(state, u, 2, null);
  if (u.side === 'hero' && state.party.regen && u.hp > 0) healUnit(state, u, state.party.regen, null);
  for (const k of Object.keys(u.cds)) if (u.cds[k] > 0) u.cds[k]--;
  if (u.status.stun) {
    delete u.status.stun;
    log(state, u.name + ' is stunned and loses the turn.');
    event(state, { type: 'float', x: u.x, y: u.y, text: 'STUNNED', color: '#ffd60a' });
    u.moved = true; u.acted = true;
  }
  checkObjective(state);
}

export function endActivation(state) {
  const u = currentUnit(state);
  if (u) { u.moved = true; u.acted = true; }
  state.turnIdx++;
  refreshIntents(state);
  let next = currentUnit(state);
  if (!next && !state.over) {
    endRound(state);
    next = currentUnit(state);
  }
  if (next && !state.over) startActivation(state, next);
  refreshIntents(state);
  return next;
}

function endRound(state) {
  const m = state.mission;
  // The pilgrim walks toward the gate, avoiding foes where he can.
  if (state.pilgrim && state.pilgrim.hp > 0) movePilgrim(state);
  if (m.objective === 'seize') {
    const gate = gateTile(state);
    if (gate && alive(state, 'hero').some((h) => h.x === gate.x && h.y === gate.y)) return win(state, 'The gate is seized!');
  }
  if (m.objective === 'defend' && state.round >= m.rounds) return win(state, 'The banner still flies!');
  if (m.objective === 'survive' && state.round >= m.rounds) return win(state, 'You outlasted the ashfall!');
  beginRound(state);
}

export function gateTile(state) {
  for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) {
    if (state.map[y][x] === 'G') return { x, y };
  }
  return null;
}

function movePilgrim(state) {
  const p = state.pilgrim, gate = gateTile(state);
  if (!gate) return;
  const reach = reachableTiles(state, p);
  let best = null, bestScore = Infinity;
  for (const tile of reach.values()) {
    const danger = alive(state, 'enemy').some((e) => dist(e, tile) <= 2) ? 6 : 0;
    const score = dist(tile, gate) + danger;
    if (score < bestScore) { bestScore = score; best = tile; }
  }
  if (best) { p.x = best.x; p.y = best.y; event(state, { type: 'move', unitId: p.id, path: [best] }); }
  if (p.x === gate.x && p.y === gate.y) win(state, 'Old Tam reaches the gate!');
}

function win(state, why) {
  if (state.over) return;
  state.over = { result: 'win', why };
  state.xpEarned += 30;
  log(state, 'VICTORY — ' + why);
  event(state, { type: 'banner', text: 'VICTORY' });
}
function lose(state, why) {
  if (state.over) return;
  state.over = { result: 'lose', why };
  log(state, 'DEFEAT — ' + why);
  event(state, { type: 'banner', text: 'DEFEAT' });
}

function pendingReinforcements(state) {
  const re = state.mission.reinforcements;
  if (!re) return false;
  return Object.keys(re).some((k) => Number(k) >= state.round - 1 && re[k] && re[k].length);
}

export function checkObjective(state) {
  if (state.over) return;
  const heroes = alive(state, 'hero').filter((u) => !u.pilgrim);
  const enemies = alive(state, 'enemy');
  if (!heroes.length) return lose(state, 'The banner falls with its bearers.');
  if (state.pilgrim && state.pilgrim.hp <= 0) return lose(state, 'Old Tam did not make it.');
  if (state.banner && state.banner.hp <= 0) return lose(state, 'The banner is torn down.');
  const obj = state.mission.objective;
  if (obj === 'boss') {
    if (!enemies.some((e) => e.boss)) return win(state, 'The Cinder King is ash.');
  } else if (obj === 'rout' && !enemies.length) {
    return win(state, 'The field is yours.');
  } else if (obj === 'seize' && !enemies.length) {
    return win(state, 'The chapel is cleared and the gate is yours.');
  } else if ((obj === 'defend' || obj === 'survive') && !enemies.length && !pendingReinforcements(state)) {
    return win(state, obj === 'defend' ? 'The banner still flies — the field is clear!' : 'You outlasted the ashfall!');
  }
}

// ---- enemy AI ---------------------------------------------------------
// Every enemy telegraphs: a state label (HUNTING / AIMING / CHARGING /
// FLEEING / GUARDING / PLANTING / MENDING), a target and an arrow tile.
export function planIntent(state, u) {
  if (u.hp <= 0 || u.side !== 'enemy') return null;
  if (u.staggered) return { label: 'STAGGERED', targetId: null, x: u.x, y: u.y };
  const heroes = alive(state, 'hero');
  if (!heroes.length) return null;
  const hurt = u.hp <= u.maxHp * 0.3;
  if (u.ai === 'hex') {
    const wounded = alliesOf(state, u).filter((a) => a.hp < a.maxHp * 0.55).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (wounded && dist(u, wounded) <= 4) return { label: 'MENDING', targetId: wounded.id, x: wounded.x, y: wounded.y };
  }
  if (hurt && (u.ai === 'aim' || u.ai === 'hex' || u.ai === 'sapper')) {
    const away = [...reachableTiles(state, u).values()]
      .sort((a, b) => Math.min(...heroes.map((h) => dist(h, b))) - Math.min(...heroes.map((h) => dist(h, a))))[0];
    return { label: 'FLEEING', targetId: null, x: away ? away.x : u.x, y: away ? away.y : u.y };
  }
  if (state.banner && state.mission.objective === 'defend' && (u.ai === 'hunt' || u.ai === 'charge') && dist(u, state.banner) <= 6) {
    return { label: u.ai === 'charge' ? 'CHARGING' : 'HUNTING', targetId: 'banner', x: state.banner.x, y: state.banner.y };
  }
  const target = pickTarget(state, u, heroes);
  const label = { hunt: 'HUNTING', aim: 'AIMING', charge: 'CHARGING', hex: 'HEXING', sapper: 'PLANTING', wraith: 'STALKING', boss: u.phase === 2 ? 'BURNING' : 'GUARDING' }[u.ai] || 'HUNTING';
  return { label, targetId: target.id, x: target.x, y: target.y };
}

function pickTarget(state, u, heroes) {
  const scored = heroes.map((h) => {
    let score = dist(u, h) * 2 + h.hp * 0.25;
    if (h.pilgrim) score -= 6;
    if (u.ai === 'wraith') score = h.hp; // stalks the wounded
    if (h.hp <= u.atk) score -= 8; // finish kills
    return { h, score };
  }).sort((a, b) => a.score - b.score);
  return scored[0].h;
}

export function refreshIntents(state) {
  for (const u of alive(state, 'enemy')) {
    if (!u.staggered) u.intent = planIntent(state, u);
    else u.intent = { label: 'STAGGERED', targetId: null, x: u.x, y: u.y };
  }
}

// Score a tile an enemy might end its move on: can it hit its target,
// does terrain help, is it standing in a fissure like a fool?
function tileScore(state, u, tile, target) {
  let score = 0;
  const d = dist(tile, target);
  if (d <= u.range) score += 40;
  score -= Math.max(0, d - u.range) * 6;
  const t = terrainAt(state, tile.x, tile.y);
  if (t.high) score += 5;
  if (t.cover && u.range > 1) score += 4;
  if (t.hazard) score -= 25;
  // Prefer shove angles that put the target's back to a hazard or wall.
  if (u.push && d === 1) {
    const fake = { ...u, x: tile.x, y: tile.y };
    const preview = pushPreview(state, fake, target, u.push);
    if (preview) score += preview.extra * 2.2;
  }
  return score;
}

export function runEnemyTurn(state, u) {
  if (state.over || u.hp <= 0) return;
  const intent = u.intent || planIntent(state, u);
  if (u.staggered || (intent && intent.label === 'STAGGERED')) {
    log(state, u.name + ' reels, its plan spoiled — it only repositions.');
    u.staggered = false;
    const heroes = alive(state, 'hero');
    const away = [...reachableTiles(state, u).values()]
      .sort((a, b) => Math.min(...heroes.map((h) => dist(h, b))) - Math.min(...heroes.map((h) => dist(h, a))))[0];
    if (away) doMove(state, u, away.x, away.y);
    return;
  }
  if (intent.label === 'MENDING') {
    const ally = state.units.find((x) => x.id === intent.targetId && x.hp > 0);
    if (ally) {
      moveToward(state, u, ally, 2);
      if (dist(u, ally) <= 3) { healUnit(state, ally, 8, u); u.acted = true; return; }
    }
  }
  if (intent.label === 'FLEEING') {
    doMove(state, u, intent.x, intent.y);
    const near = alive(state, 'hero').filter((h) => dist(u, h) <= u.range).sort((a, b) => a.hp - b.hp)[0];
    if (near) doAttack(state, u, near);
    return;
  }
  if (u.ai === 'sapper') {
    const heroes = alive(state, 'hero');
    const cluster = heroes.slice().sort((a, b) =>
      heroes.filter((h) => dist(h, b) <= 1).length - heroes.filter((h) => dist(h, a) <= 1).length)[0];
    if (cluster) {
      moveToward(state, u, cluster, 2);
      if (dist(u, cluster) <= 3 && !state.bombs.some((b) => b.x === cluster.x && b.y === cluster.y)) {
        state.bombs.push({ x: cluster.x, y: cluster.y });
        u.acted = true;
        log(state, u.name + ' plants a bomb — it bursts next round!');
        event(state, { type: 'float', x: cluster.x, y: cluster.y, text: '💣 BOMB', color: '#ffb703' });
        return;
      }
    }
  }
  if (intent.targetId === 'banner' && state.banner) {
    moveToward(state, u, state.banner, u.range);
    if (dist(u, state.banner) <= u.range) {
      state.banner.hp -= u.atk; u.acted = true;
      log(state, u.name + ' tears at the banner for ' + u.atk + '! (' + Math.max(0, state.banner.hp) + ' left)');
      event(state, { type: 'damage', x: state.banner.x, y: state.banner.y, amount: u.atk, label: 'BANNER' });
      checkObjective(state);
    }
    return;
  }
  let target = state.units.find((x) => x.id === intent.targetId && x.hp > 0);
  if (!target) target = pickTarget(state, u, alive(state, 'hero'));
  if (!target) return;
  // Choose the best reachable tile, then strike if in range.
  const reach = [...reachableTiles(state, u).values()];
  reach.sort((a, b) => tileScore(state, u, b, target) - tileScore(state, u, a, target));
  const best = reach[0];
  if (best && (best.x !== u.x || best.y !== u.y)) doMove(state, u, best.x, best.y);
  if (dist(u, target) <= u.range && target.hp > 0) {
    doAttack(state, u, target);
    if (u.ai === 'wraith' && u.hp > 0) healUnit(state, u, 3, null);
  } else {
    log(state, u.name + ' ' + intent.label.toLowerCase() + ' toward ' + target.name + '.');
  }
}

function moveToward(state, u, target, wantRange) {
  const reach = [...reachableTiles(state, u).values()];
  reach.sort((a, b) => {
    const da = Math.abs(dist(a, target) - wantRange), db = Math.abs(dist(b, target) - wantRange);
    return da - db;
  });
  const best = reach[0];
  if (best && (best.x !== u.x || best.y !== u.y)) doMove(state, u, best.x, best.y);
}

// ---- campaign progression ---------------------------------------------
export function draftChoices(state) {
  const pool = UPGRADES.filter((up) => !state.party.upgrades.includes(up.id) || ['hearts', 'edges'].includes(up.id));
  return state.rng.shuffle(pool).slice(0, 3).map((u) => u.id);
}

export function applyUpgrade(party, upgradeId) {
  const up = UPGRADES.find((u) => u.id === upgradeId);
  if (!up) return false;
  up.apply(party);
  party.upgrades.push(upgradeId);
  return true;
}

export function awardXp(party, xp) {
  party.xp += xp;
  let leveled = false;
  while (party.xp >= party.level * 60) {
    party.xp -= party.level * 60;
    party.level++;
    leveled = true;
  }
  return leveled;
}

export function gradeBattle(state) {
  if (!state.over || state.over.result !== 'win') return '—';
  let score = 100 - (state.round - 1) * 4 - state.heroesDown * 18;
  const hpLeft = alive(state, 'hero').reduce((s, u) => s + u.hp / u.maxHp, 0) / Math.max(1, alive(state, 'hero').length);
  score += Math.round(hpLeft * 20) - 10;
  score += Math.min(10, (state.chainBest || 0) * 2 + (state.spoiled || 0)); // shove-chain play is graded
  if (score >= 88) return 'S';
  if (score >= 72) return 'A';
  if (score >= 55) return 'B';
  return 'C';
}

// Greedy hero bot: proves missions terminate and are winnable. Used by the
// self-test and the in-game "Auto" demo toggle.
export function runHeroBotTurn(state, u) {
  if (state.over || u.hp <= 0 || u.pilgrim) return;
  const foes = alive(state, 'enemy');
  if (!foes.length) return;
  // Heal a badly hurt ally if able.
  const healId = u.abilities.find((id) => ABILITIES[id].kind === 'heal');
  if (healId && !(u.cds[healId] > 0)) {
    const hurt = [u, ...alliesOf(state, u)].filter((a) => a.hp < a.maxHp * 0.45 && dist(u, a) <= ABILITIES[healId].range)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt) { doAbility(state, u, healId, hurt.x, hurt.y); return; }
  }
  // Best (tile, target, action) by expected value, hazards counted double.
  let best = null;
  const tiles = [...reachableTiles(state, u).values()];
  for (const tile of tiles) {
    const ghost = { ...u, x: tile.x, y: tile.y };
    for (const foe of foes) {
      const options = [{ abilityId: null, range: u.range, dmg: u.atk, push: u.push }];
      for (const id of u.abilities) {
        const ab = ABILITIES[id];
        if ((ab.kind === 'shove' || ab.kind === 'chain') && !(u.cds[id] > 0)) {
          options.push({ abilityId: id, range: ab.range, dmg: ab.dmg, push: ab.push || 0 });
        }
      }
      for (const opt of options) {
        if (dist(ghost, foe) > opt.range) continue;
        const calc = damageCalc(state, ghost, foe, opt.dmg);
        const preview = opt.push ? pushPreview(state, ghost, foe, opt.push) : null;
        let value = (calc.dmg + (preview ? preview.extra * 1.6 : 0)) * calc.hit / 100;
        if (calc.dmg + (preview ? preview.extra : 0) >= foe.hp + foe.shield) value += 14;
        if (foe.boss) value += 3;
        const t = terrainAt(state, tile.x, tile.y);
        if (t.hazard) value -= 18;
        if (t.high) value += 1.5;
        if (!best || value > best.value) best = { value, tile, foe, abilityId: opt.abilityId };
      }
    }
  }
  if (best) {
    if (best.tile.x !== u.x || best.tile.y !== u.y) doMove(state, u, best.tile.x, best.tile.y);
    if (best.abilityId) doAbility(state, u, best.abilityId, best.foe.x, best.foe.y);
    else if (best.foe.hp > 0) doAttack(state, u, best.foe);
    return;
  }
  // No shot: advance on the objective / nearest foe, prefer safe ground.
  const gate = gateTile(state);
  const goal = state.mission.objective === 'seize' && gate ? gate
    : state.banner && state.mission.objective === 'defend' ? state.banner
    : foes.slice().sort((a, b) => dist(u, a) - dist(u, b))[0];
  const reach = tiles.sort((a, b) => {
    const score = (t) => dist(t, goal) + (terrainAt(state, t.x, t.y).hazard ? 8 : 0);
    return score(a) - score(b);
  });
  if (reach[0] && (reach[0].x !== u.x || reach[0].y !== u.y)) doMove(state, u, reach[0].x, reach[0].y);
}

// Play a whole battle with bots on both sides; returns the finished state.
export function autoPlay(state, maxActivations = 600) {
  let steps = 0;
  let u = currentUnit(state);
  if (u) startActivation(state, u);
  while (!state.over && steps < maxActivations) {
    u = currentUnit(state);
    if (!u) break;
    if (u.side === 'enemy') runEnemyTurn(state, u);
    else runHeroBotTurn(state, u);
    steps++;
    endActivation(state);
  }
  return { state, steps };
}
