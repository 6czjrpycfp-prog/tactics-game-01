# ⛓ SHOVECHAIN — every hit shoves: chain shoves to spoil telegraphed intents and slam foes into fissures: 6 heroes, 12 abilities, 11 foes + 2-phase boss, 8 missions, 24 upgrades, 9 terrains

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/6czjrpycfp-prog/tactics-game-01/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/6czjrpycfp-prog/tactics-game-01/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Play it:** https://6czjrpycfp-prog.github.io/tactics-game-01/game/

An original turn-based tactics game built for the make.fun bounty
*best-turn-based-tactics-game-20261213-1600*. Six heroes carry the last banner across eight missions — and the whole art
of the game is the **shove chain**: almost every strike shoves its target,
and every shove that moves, slams or spoils a foe builds the chain, making
every later hero strike that round hit +1 harder per link (cap +4).

## The one verb, done deep

- **Shove physics** — push foes into ember fissures (+6), cold rivers (+5),
  basalt walls, trees and each other (collision +3, may **STUN**). Blast
  flasks shove survivors outward; tide and gale shove two tiles.
- **Shove chain** — chain shoves across heroes in one round: each link
  adds +1 damage to hero strikes (cap +4), shown in the forecast as
  SHOVE CHAIN ×N, tracked in the HUD, and graded at mission's end with
  your best chain and spoiled-intent count.
- **Spoil the plan** — every enemy telegraphs its intent with a red arrow
  and a state label (HUNTING / AIMING / CHARGING / FLEEING / MENDING /
  PLANTING / STALKING / GUARDING). Any shove **cancels** that telegraphed
  attack and leaves the foe STAGGERED, able only to reposition.
- **Positioning math** — flanking +2 (ally opposite the foe), high ground
  ▲ +1 damage, emberwood cover −2 vs ranged, ruins ✚ heal neighbours,
  bridges over rivers, fissure rings around gates.
- **Forecast before you commit** — hit %, damage with every modifier named,
  crit %, the exact shove result and destination tile, counterattack, and
  a ☠ LETHAL marker. A miss tells you the odds you rolled against.

## Content

- **6 named heroes**, each with a shove and a signature ability (12 total):
  Mira the Banneret (Banner Slam, Rally), Fen the Ember Archer (Ember
  Shot, Piercing Volley), Sella the Tide Caller (Tide Push, Mending Rain),
  Bram the Stone Warden (Bulwark Shove, Shield Wall), Kael the Gale
  Duelist (Gale Kick, Swapstep), Piri the Spark Alchemist (Blast Flask,
  Chain Spark) — with cooldowns, burn/poison/freeze/stun/shield statuses.
- **11 enemy kinds + a two-phase boss**: Ash Raider, Cinder Crossbow, Slag
  Brute, Ash Hexer (poisons and mends its own), Ember Wolf, Bomb Sapper
  (plants bombs that burst next round), Ash Wraith (freezes and drains),
  Pike Revenant (telegraphs a two-tile shove), Pyre Cultist (burns and
  mends), Ash Mortar (long-range bursting shells), Gloom Stalker (poisons
  the wounded), and **THE CINDER KING**, who ignites at half health and
  summons wraiths. Eight readable AI states: HUNTING / AIMING / CHARGING /
  HEXING / PLANTING / STALKING / MENDING / FLEEING.
- **8 campaign missions** with distinct objectives: rout at Ember Ford,
  seize the Sunken Chapel gate, escort Old Tam across the river, defend
  the banner for 8 turns at the Ember Gate, survive 6 turns of ashfall
  reinforcements, slay the King on his throne of cinders, break the pike
  line on the causeway, and hold the banner one last night.
- **Skirmish** (seeded arena) and **Endless waves** modes.
- **Interleaved initiative** — the turn-order strip is speed-ordered across
  both sides, so wolves and duelists act before brutes.
- **Progression** — XP and party levels, plus a 1-of-3 upgrade draft after
  every win (24 party upgrades — 2,024 possible draft offers: Heavy Slam,
  Gale Boots, Cinder Thorns, Avalanche Slam, Crossfire Drill…).
  Campaign progress persists in `localStorage`.
- Move-range (blue) and strike-range (red) overlays, path preview, undo
  move, damage forecast, battle log, particles, screen shake, floating
  damage, WebAudio synth sounds, pause and help overlays, seeded RNG.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Select / move (blue) / strike (red) / abilities / buttons |
| Hover a foe | Damage + shove forecast |
| `Tab` | Cycle hero inspection |
| `1` / `2` | Choose ability |
| `Space` / `E` | Wait / end turn |
| `U` | Undo move (before acting) |
| `Esc` / right-click | Cancel |
| `P` / `M` | Pause / mute |

## Run locally

```sh
node serve.ts        # then open http://localhost:8080/
```

The game is static files under `game/` with no build step and no network
requests; every sprite and sound is generated in code. `main.ts` is the
make.fun hand-in program: it stages `game/` and `screenshots/` into
`MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json` with the
kit's `buildDossier`.

## Layout

- `game/src/data.js` — terrain, heroes, enemies, abilities, missions, upgrades
- `game/src/engine.js` — movement, push combat, forecast, intents, AI, objectives
- `game/src/render.js` — all canvas drawing: board, units, HUD, screens
- `game/src/input.js` — mouse / keyboard / touch
- `game/src/audio.js` — WebAudio synth effects
- `game/src/shots.js` — deterministic screenshot staging (`?shot=cover` etc.)
- `game/src/main.js` — screen flow, persistence, enemy pacing, FX
- `game/src/rng.js` — seeded mulberry32

MIT licensed. All names, art, maps and sounds are original.
