// ASHBANNER static data: terrain, the six heroes, eleven enemy kinds plus
// the Cinder King, twenty-four party upgrades and the eight campaign missions.
// Everything here is plain data; engine.js gives it behaviour.

export const GRID_W = 12;
export const GRID_H = 9;

// Terrain legend for the ASCII maps below.
// cost: movement points to enter (99 = impassable). cover: ranged damage
// soaked. high: high ground. hazard: damage when shoved in / starting a
// turn there. heal: restored when starting a turn there or beside it.
export const TERRAIN = {
  '.': { name: 'Ash plain', cost: 1, cover: 0 },
  F: { name: 'Emberwood', cost: 2, cover: 2 },
  H: { name: 'High crag', cost: 2, cover: 0, high: true },
  '~': { name: 'Cold river', cost: 99, cover: 0, hazard: 5, hazardName: 'the river' },
  R: { name: 'Old ruin', cost: 1, cover: 1, heal: 2 },
  E: { name: 'Ember fissure', cost: 2, cover: 0, hazard: 6, hazardName: 'the fissure' },
  B: { name: 'Plank bridge', cost: 1, cover: 0 },
  '#': { name: 'Basalt wall', cost: 99, cover: 0, solid: true },
  G: { name: 'Ember gate', cost: 1, cover: 1, gate: true },
};

// Ability kinds understood by the engine:
//  shove   damage + push the target away from the user
//  heal    restore an ally (or self)
//  swap    trade places with any unit in range
//  blast   3x3 damage, survivors pushed outward from the centre
//  shield  grant shield points to self / adjacent allies
//  chain   damage that arcs to nearby enemies
//  rally   allies in radius gain attack and movement this round
//  volley  damage every enemy in a straight line
export const ABILITIES = {
  bannerSlam: { name: 'Banner Slam', kind: 'shove', dmg: 5, push: 1, range: 1, cd: 0, icon: '⚑', desc: '5 dmg, shove 1. Slam foes into walls & fissures.' },
  rally: { name: 'Rally the Ash', kind: 'rally', radius: 2, cd: 3, icon: '✦', desc: 'Allies within 2: +2 ATK, +2 MOVE this round.' },
  emberShot: { name: 'Ember Shot', kind: 'shove', dmg: 5, push: 1, range: 3, cd: 0, status: 'burn', icon: '➶', desc: '5 dmg, shove 1, sets BURN. Push foes off crags.' },
  volley: { name: 'Piercing Volley', kind: 'volley', dmg: 7, range: 4, cd: 3, icon: '≫', desc: '7 dmg to every foe in a straight line.' },
  tidePush: { name: 'Tide Push', kind: 'shove', dmg: 3, push: 2, range: 2, cd: 0, icon: '≈', desc: '3 dmg, shove 2. Drown raiders, break charges.' },
  mendingRain: { name: 'Mending Rain', kind: 'heal', amount: 9, range: 3, cd: 2, icon: '✚', desc: 'Heal an ally for 9 and cleanse poison/burn.' },
  bulwarkShove: { name: 'Bulwark Shove', kind: 'shove', dmg: 6, push: 1, range: 1, cd: 0, selfShield: 4, icon: '⛨', desc: '6 dmg, shove 1, gain 4 shield.' },
  shieldWall: { name: 'Shield Wall', kind: 'shield', amount: 7, radius: 1, cd: 3, icon: '▦', desc: 'Self + adjacent allies gain 7 shield.' },
  galeKick: { name: 'Gale Kick', kind: 'shove', dmg: 4, push: 2, range: 1, cd: 0, icon: '≋', desc: '4 dmg, shove 2. Kick foes into hazards.' },
  swapstep: { name: 'Swapstep', kind: 'swap', range: 4, cd: 2, icon: '⇄', desc: 'Swap places with any unit within 4.' },
  blastFlask: { name: 'Blast Flask', kind: 'blast', dmg: 5, range: 3, cd: 3, icon: '✸', desc: '3×3 blast: 5 dmg, survivors shoved outward.' },
  chainSpark: { name: 'Chain Spark', kind: 'chain', dmg: 5, range: 3, jumps: 2, cd: 3, icon: 'ϟ', desc: '5 dmg arcing to 2 more nearby foes.' },
};

export const HEROES = [
  { id: 'mira', name: 'Mira', title: 'Banneret', hp: 27, atk: 7, move: 4, range: 1, speed: 6, push: 1, color: '#2ec4b6', accent: '#ffd166', glyph: '⚑', abilities: ['bannerSlam', 'rally'], blurb: 'Carries the last banner of the Ember Court.' },
  { id: 'fen', name: 'Fen', title: 'Ember Archer', hp: 19, atk: 6, move: 4, range: 3, speed: 8, push: 0, color: '#7bd88f', accent: '#ff9f43', glyph: '➶', abilities: ['emberShot', 'volley'], blurb: 'Shoots from crags; arrows that shove.' },
  { id: 'sella', name: 'Sella', title: 'Tide Caller', hp: 20, atk: 5, move: 4, range: 2, speed: 7, push: 1, color: '#4cc9f0', accent: '#caf0f8', glyph: '≈', abilities: ['tidePush', 'mendingRain'], blurb: 'The river answers her, mostly by pushing.' },
  { id: 'bram', name: 'Bram', title: 'Stone Warden', hp: 35, atk: 8, move: 3, range: 1, speed: 4, push: 1, color: '#b8b8d1', accent: '#ffd166', glyph: '⛨', abilities: ['bulwarkShove', 'shieldWall'], blurb: 'A wall that walks toward you.' },
  { id: 'kael', name: 'Kael', title: 'Gale Duelist', hp: 22, atk: 7, move: 5, range: 1, speed: 10, push: 1, color: '#c77dff', accent: '#e0aaff', glyph: '≋', abilities: ['galeKick', 'swapstep'], blurb: 'First to move, last to be where you aimed.' },
  { id: 'piri', name: 'Piri', title: 'Spark Alchemist', hp: 18, atk: 6, move: 4, range: 2, speed: 9, push: 0, color: '#ffb703', accent: '#fb8500', glyph: '✸', abilities: ['blastFlask', 'chainSpark'], blurb: 'Bottles lightning; throws the bottle too.' },
];

export const ENEMIES = {
  raider: { name: 'Ash Raider', hp: 16, atk: 6, move: 4, range: 1, speed: 6, push: 1, color: '#e76f51', glyph: '†', ai: 'hunt', blurb: 'Shoves heroes toward the fissures.' },
  crossbow: { name: 'Cinder Crossbow', hp: 13, atk: 6, move: 3, range: 3, speed: 5, push: 0, color: '#d62828', glyph: '✛', ai: 'aim', blurb: 'Telegraphs its shot; push it to spoil the aim.' },
  brute: { name: 'Slag Brute', hp: 34, atk: 9, move: 3, range: 1, speed: 3, push: 2, color: '#9d4edd', glyph: '♜', ai: 'charge', blurb: 'Slow, huge, shoves two tiles.' },
  hexer: { name: 'Ash Hexer', hp: 14, atk: 5, move: 3, range: 2, speed: 7, push: 0, color: '#6a4c93', glyph: '☾', ai: 'hex', status: 'poison', blurb: 'Poisons heroes, mends its own.' },
  wolf: { name: 'Ember Wolf', hp: 12, atk: 5, move: 6, range: 1, speed: 11, push: 0, color: '#f4845f', glyph: '♞', ai: 'hunt', blurb: 'Fastest thing on the field.' },
  sapper: { name: 'Bomb Sapper', hp: 13, atk: 4, move: 4, range: 2, speed: 8, push: 0, color: '#bc6c25', glyph: '●', ai: 'sapper', blurb: 'Plants a bomb that bursts next round.' },
  wraith: { name: 'Ash Wraith', hp: 15, atk: 6, move: 5, range: 1, speed: 9, push: 0, color: '#adb5bd', glyph: '♟', ai: 'wraith', status: 'freeze', blurb: 'Freezes the wounded; drains to heal.' },
  lancer: { name: 'Pike Revenant', hp: 15, atk: 7, move: 5, range: 1, speed: 8, push: 2, color: '#e63946', glyph: '♝', ai: 'charge', blurb: 'Telegraphs a two-tile shove. Sidestep or spoil it.' },
  cultist: { name: 'Pyre Cultist', hp: 13, atk: 5, move: 3, range: 2, speed: 6, push: 0, color: '#f77f00', glyph: '♨', ai: 'hex', status: 'burn', blurb: 'Sets heroes burning, mends its own.' },
  mortar: { name: 'Ash Mortar', hp: 12, atk: 5, move: 2, range: 3, speed: 4, push: 1, color: '#90a955', glyph: '✹', ai: 'sapper', blurb: 'Plants bursting shells from far off.' },
  stalker: { name: 'Gloom Stalker', hp: 14, atk: 7, move: 5, range: 1, speed: 10, push: 0, color: '#5a189a', glyph: '♠', ai: 'wraith', status: 'poison', blurb: 'Poisons the wounded; drains to heal.' },
  cinderKing: { name: 'THE CINDER KING', hp: 72, atk: 10, move: 3, range: 2, speed: 5, push: 2, color: '#ff5400', glyph: '♚', ai: 'boss', boss: true, blurb: 'Two phases. At half health the throne burns.' },
};

// Party-wide upgrades drafted 1-of-3 between missions.
export const UPGRADES = [
  { id: 'hearts', name: 'Ember Hearts', icon: '♥', desc: 'All heroes +5 max HP and heal 5.', apply: (p) => { p.bonusHp += 5; } },
  { id: 'edges', name: 'Sharpened Edges', icon: '⚔', desc: 'All heroes +1 ATK.', apply: (p) => { p.bonusAtk += 1; } },
  { id: 'boots', name: 'Gale Boots', icon: '≋', desc: 'All heroes +1 MOVE.', apply: (p) => { p.bonusMove += 1; } },
  { id: 'slam', name: 'Heavy Slam', icon: '✸', desc: 'Collision & hazard shoves deal +3.', apply: (p) => { p.collisionBonus += 3; } },
  { id: 'thorns', name: 'Cinder Thorns', icon: '♠', desc: 'Attackers take 2 when they hit a hero.', apply: (p) => { p.thorns += 2; } },
  { id: 'regen', name: 'Slow Mending', icon: '✚', desc: 'Heroes heal 2 at the start of their turn.', apply: (p) => { p.regen += 2; } },
  { id: 'crit', name: 'Keen Eyes', icon: '◎', desc: '+12% critical chance for heroes.', apply: (p) => { p.critBonus += 0.12; } },
  { id: 'longshot', name: 'Longshot', icon: '➶', desc: 'Ranged heroes +1 range.', apply: (p) => { p.rangeBonus += 1; } },
  { id: 'swift', name: 'Swift Hands', icon: 'ϟ', desc: 'Ability cooldowns are 1 shorter.', apply: (p) => { p.cdBonus += 1; } },
  { id: 'aegis', name: 'Aegis Charm', icon: '⛨', desc: 'Heroes start each battle with 6 shield.', apply: (p) => { p.startShield += 6; } },
  { id: 'flank', name: 'Pincer Drill', icon: '⇄', desc: 'Flanking deals +2 extra damage.', apply: (p) => { p.flankBonus += 2; } },
  { id: 'banner', name: 'Taller Banner', icon: '⚑', desc: 'Heroes beside an ally deal +1 ATK.', apply: (p) => { p.allyBonus += 1; } },
  { id: 'hearts2', name: 'Second Hearts', icon: '♥', desc: 'All heroes +8 max HP and heal 8.', apply: (p) => { p.bonusHp += 8; } },
  { id: 'edges2', name: 'Whetstone Rite', icon: '⚔', desc: 'All heroes +2 ATK.', apply: (p) => { p.bonusAtk += 2; } },
  { id: 'boots2', name: 'Stormstride', icon: '≋', desc: 'All heroes +1 MOVE, again.', apply: (p) => { p.bonusMove += 1; } },
  { id: 'slam2', name: 'Avalanche Slam', icon: '✸', desc: 'Collision & hazard shoves deal +5.', apply: (p) => { p.collisionBonus += 5; } },
  { id: 'thorns2', name: 'Briar of Cinders', icon: '♠', desc: 'Attackers take 3 when they hit a hero.', apply: (p) => { p.thorns += 3; } },
  { id: 'regen2', name: 'River Mending', icon: '✚', desc: 'Heroes heal 3 at the start of their turn.', apply: (p) => { p.regen += 3; } },
  { id: 'crit2', name: 'Hawk Eyes', icon: '◎', desc: '+18% critical chance for heroes.', apply: (p) => { p.critBonus += 0.18; } },
  { id: 'longshot2', name: 'Farshot', icon: '➶', desc: 'Ranged heroes +1 range, again.', apply: (p) => { p.rangeBonus += 1; } },
  { id: 'swift2', name: 'Quickened Ash', icon: 'ϟ', desc: 'Ability cooldowns are 1 shorter, again.', apply: (p) => { p.cdBonus += 1; } },
  { id: 'aegis2', name: 'Aegis of the Ford', icon: '⛨', desc: 'Heroes start each battle with 10 shield.', apply: (p) => { p.startShield += 10; } },
  { id: 'flank2', name: 'Crossfire Drill', icon: '⇄', desc: 'Flanking deals +3 extra damage.', apply: (p) => { p.flankBonus += 3; } },
  { id: 'banner2', name: 'Banner of the Court', icon: '⚑', desc: 'Heroes beside an ally deal +2 ATK.', apply: (p) => { p.allyBonus += 2; } },
];

export function freshParty() {
  return {
    level: 1, xp: 0, unlocked: 1, cleared: [], upgrades: [],
    bonusHp: 0, bonusAtk: 0, bonusMove: 0, collisionBonus: 0, thorns: 0,
    regen: 0, critBonus: 0, rangeBonus: 0, cdBonus: 0, startShield: 0,
    flankBonus: 0, allyBonus: 0,
  };
}

// Eight hand-built maps. heroes/enemies: [kind, x, y]. objective kinds:
// rout | seize | escort | defend | survive | boss.
export const MISSIONS = [
  {
    id: 1, name: 'Ember Ford', place: 'The cold river, dawn', objective: 'rout', rounds: 0,
    story: 'Raiders hold the ford. Shove them into the river they guard.',
    goalText: 'Rout every raider',
    map: [
      '....F..~~...',
      '.F......~~.F',
      '....HH..B...',
      '..F.HH..B.F.',
      '......E.B...',
      '.R....E.~~..',
      '....F...~~F.',
      '..F.....B...',
      '....R.F.~~..',
    ],
    heroes: [[1, 4], [2, 3], [1, 6], [2, 5], [3, 4], [1, 2]],
    enemies: [['raider', 9, 3], ['raider', 10, 5], ['crossbow', 11, 2], ['wolf', 10, 6], ['raider', 10, 7]],
  },
  {
    id: 2, name: 'The Sunken Chapel', place: 'Ruins that still heal', objective: 'seize', rounds: 0,
    story: 'Take the chapel gate. Ruins mend whoever stands beside them.',
    goalText: 'Seize the Ember Gate (end a round on it)',
    map: [
      '..F..R...F..',
      '.##..R..##..',
      '.#....FF..#.',
      '...F......G.',
      '.R..##..F...',
      '....##....F.',
      '..F....R....',
      '.##..F...##.',
      '....F...R...',
    ],
    heroes: [[0, 4], [1, 3], [1, 5], [2, 4], [0, 2], [0, 6]],
    enemies: [['raider', 8, 3], ['hexer', 9, 5], ['crossbow', 10, 1], ['wolf', 7, 6], ['raider', 8, 7], ['sapper', 7, 1]],
  },
  {
    id: 3, name: "Pilgrim's Crossing", place: 'One old pilgrim, one gate', objective: 'escort', rounds: 0,
    story: 'Walk the pilgrim to the far gate. Wolves smell fear and soup.',
    goalText: 'Escort the pilgrim to the Ember Gate',
    map: [
      '....~~...F..',
      '.F..~~......',
      '....B..F..#.',
      '..F.B....F..',
      '....B..E...G',
      '.R..~~..E...',
      '....~~...F..',
      '..F.B....#..',
      '....~~..F...',
    ],
    heroes: [[1, 4], [2, 3], [1, 6], [2, 5], [3, 4], [0, 2]],
    enemies: [['wolf', 8, 2], ['wolf', 9, 6], ['raider', 10, 4], ['crossbow', 11, 1], ['hexer', 9, 3], ['raider', 8, 7]],
    pilgrim: [0, 4],
  },
  {
    id: 4, name: 'Hold the Ember Gate', place: 'The banner must not fall', objective: 'defend', rounds: 8,
    story: 'Eight rounds. They come for the banner; the fissures are yours.',
    goalText: 'Defend the banner for 8 rounds',
    map: [
      '...F....F...',
      '.F....E...F.',
      '....H.E.H...',
      '..F...E...F.',
      '.R...EGE..R.',
      '..F...E...F.',
      '....H.E.H...',
      '.F....E...F.',
      '...F....F...',
    ],
    heroes: [[4, 4], [4, 3], [4, 5], [8, 4], [3, 2], [8, 6]],
    enemies: [['raider', 9, 4], ['brute', 10, 4], ['crossbow', 11, 2], ['wolf', 9, 7], ['hexer', 10, 6], ['sapper', 9, 1], ['raider', 1, 4], ['wolf', 1, 7]],
    banner: [6, 4],
  },
  {
    id: 5, name: 'Ashfall Hollow', place: 'The sky is coming down', objective: 'survive', rounds: 6,
    story: 'Survive six rounds of ashfall. Fresh foes crawl in each round.',
    goalText: 'Survive 6 rounds',
    map: [
      '.F..E....F..',
      '....E..H....',
      '..H....E..F.',
      '.F..R.....#.',
      '....R..E....',
      '..F....E..H.',
      '.H..E.......',
      '....E..F..F.',
      '.F....R.....',
    ],
    heroes: [[4, 4], [5, 3], [5, 5], [6, 4], [4, 6], [6, 2]],
    enemies: [['wraith', 9, 2], ['raider', 10, 4], ['hexer', 9, 6], ['wolf', 2, 1], ['sapper', 10, 7], ['crossbow', 11, 4]],
    reinforcements: [['wolf', 'raider'], ['wraith', 'sapper'], ['brute', 'wolf'], ['hexer', 'wraith'], ['raider', 'raider']],
  },
  {
    id: 6, name: 'Throne of Cinders', place: 'Where the banner fell', objective: 'boss', rounds: 0,
    story: 'The Cinder King waits. Push his court into his own fissures.',
    goalText: 'Defeat THE CINDER KING',
    map: [
      '..#...E...#.',
      '.F....E....F',
      '...H..E..H..',
      '..F...E...F.',
      '.R...EGE..R.',
      '..F...E...F.',
      '...H..E..H..',
      '.F....E....F',
      '..#...E...#.',
    ],
    heroes: [[2, 4], [3, 3], [3, 5], [4, 4], [2, 2], [2, 6]],
    enemies: [['cinderKing', 8, 4], ['brute', 7, 3], ['wraith', 7, 5], ['hexer', 9, 2], ['crossbow', 10, 6], ['sapper', 9, 7]],
  },
  {
    id: 7, name: 'The Pike Road', place: 'Revenants hold the causeway', objective: 'rout', rounds: 0,
    story: 'The road home is held by pikes. Shove them off their own causeway.',
    goalText: 'Rout the pike line',
    map: [
      '..F....~~.F.',
      '.H...F.~~...',
      '.....E.B..H.',
      '..F..E.B....',
      '.R...E.B..F.',
      '....FE.B....',
      '..H..E.B..R.',
      '.F....~~....',
      '...F..~~..F.',
    ],
    heroes: [[1, 4], [2, 3], [1, 6], [2, 5], [3, 4], [1, 2]],
    enemies: [['lancer', 8, 3], ['lancer', 8, 5], ['cultist', 10, 2], ['mortar', 11, 6], ['stalker', 9, 4], ['raider', 10, 7]],
  },
  {
    id: 8, name: 'The Last Light', place: 'One more night, then home', objective: 'defend', rounds: 8,
    story: 'Eight rounds under the last light. The banner stands or the road ends.',
    goalText: 'Defend the banner for 8 rounds',
    map: [
      '.F...E...F..',
      '...H.E.H..F.',
      '..F..E...H..',
      '.H...E.F....',
      '..R.EGE.R...',
      '....E...F.H.',
      '..F.E..H....',
      '.H..E....F..',
      '..F...E...F.',
    ],
    heroes: [[4, 4], [4, 3], [4, 5], [7, 4], [3, 2], [7, 6]],
    enemies: [['lancer', 9, 4], ['stalker', 10, 2], ['cultist', 10, 6], ['mortar', 11, 4], ['brute', 9, 7], ['wolf', 1, 7], ['raider', 1, 1]],
    banner: [5, 4],
  },
];

export const STATUS_INFO = {
  burn: { icon: '♨', name: 'Burn', color: '#ff7b00', desc: '2 dmg at turn start' },
  poison: { icon: '☠', name: 'Poison', color: '#80b918', desc: '2 dmg at turn start' },
  freeze: { icon: '❄', name: 'Freeze', color: '#90e0ef', desc: 'Move halved' },
  stun: { icon: '✦', name: 'Stun', color: '#ffd60a', desc: 'Skips next activation' },
  shield: { icon: '⛨', name: 'Shield', color: '#caf0f8', desc: 'Absorbs damage' },
};
