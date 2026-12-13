# Phase 3 — Military Production and Combat

**Status:** Approved complete by the user, 2026-12-13. Locked. The user approved Phase 3 as reported, including the proposed rule values in `src/rules.js` and the extensions to locked Phase 1–2 files listed below.

Starting point: the approved Phase 2 baseline (`STATE-AT-WAR-phase-2-done.zip`). Phases 1 and 2 are locked; Phase 3 extends their code only where integration required it (listed below, flagged for sign-off).

## Scope decision
The roadmap Phase 3 bullets say categories are included "as approved". Nothing beyond infantry and vehicles was approved, and the roadmap lists "unit catalog and game abstractions" and "final defensive structure roster" as unresolved. Following the Phase 2 precedent (power/supply excluded), this phase implements only:

| Roadmap bullet | Implemented |
|---|---|
| Infantry and vehicle production | Infantry Barracks builds Rifleman and Lancer; new Vehicle Factory builds Light Tank |
| Ground units | Rifleman, Lancer (infantry), Light Tank (vehicle) |
| Unit selection and movement | Click, Shift-click, Shift-drag box, Q (all), Escape; move orders by click or right-click; pathfinding around water, rock, forest, buildings |
| Combat resolution and damage model (abstract) | Deterministic instant-hit damage with class multipliers (infantry / vehicle / structure), range, cooldown |
| Destruction, repair, battlefield feedback | Units and buildings are destroyed and removed; Repair Facility heals idle units nearby (building repair is Phase 2); tracers, explosions, health bars, battle log |
| Stationary defensive installations | One: Guard Post (ground defense; fires at enemy units only) |

**Not implemented (not approved / later phase):** air, naval, artillery, rocket-artillery and unmanned categories; other defensive installations (air defense, point defense, etc.); power and supply; AI behaviour (Phase 4); victory conditions, fog of war, formations beyond tile spreading, attack-move, rally points, veterancy.

## Proposed rule values (NEED USER REVIEW)
All numbers are in `src/rules.js` and are unbalanced proposals.
- Vehicle Factory: 450 cr, 14 s, 500 hp, requires a finished Infantry Barracks. Guard Post: 220 cr, 8 s, 300 hp, requires a finished Barracks, range 5.5, 9 dmg / 0.7 s (x1 vs infantry, x0.6 vs vehicle), never targets structures.
- Rifleman 60 cr / 4 s, 60 hp, range 4, 7 dmg / 0.9 s. Lancer 90 cr / 6 s, 55 hp, range 4.5, 30 dmg / 2.2 s. Light Tank 180 cr / 10 s, 240 hp, range 5, 24 dmg / 1.5 s.
- Damage multipliers (vs infantry / vehicle / structure): Rifleman 1 / 0.35 / 0.4. Lancer 0.35 / 1.4 / 0.8. Tank 0.7 / 1 / 1.2.
- Speeds in tiles per second: Rifleman 2.4, Lancer 2.1, Tank 2.8. Idle units engage enemies within range + 2 tiles.
- Repair Facility heals idle own units within 2.5 tiles at 15 hp/s for 0.5 cr/hp.
- No population or supply cap (supply is not approved). Queue limit stays 5 per producer.

## Behaviour rules worth knowing
- Training uses the Phase 2 queue: cost is charged when queued, the oldest item per producer progresses, and the finished unit appears on the nearest free tile within 3 tiles of the producer. If no tile is free the finished order waits at 100% and keeps blocking that producer's queue.
- Units occupy exactly one tile (or are reserving the next one while stepping); two units never share a tile. A building cannot be placed on a unit's tile (reason `occupied`).
- Units with a move order do not fire; units with no order auto-engage; explicit attack orders chase the target.
- Destroyed producers lose their queued orders without refund. Buildings under construction can be damaged and destroyed.
- Everything goes through the same functions for any faction id (`SAW.combat.orderMove/orderAttack/orderStop/spawnUnit`, `SAW.game.enqueue`), so a Phase 4 AI will use the player's rules.
- **Test opponent:** the game starts with a second faction `hostile` holding a fixed outpost (HQ, 2 Guard Posts, Barracks, Depot, 2 Riflemen, 1 Light Tank). It has **no AI**: it never builds, trains or attacks. Its units and Guard Posts only defend themselves. It exists so combat can be exercised and will be replaced by real AI in Phase 4.

## Implementation
- New: `src/combat.js` (DOM-free: spawning, Dijkstra pathfinding with no corner cutting, orders, combat, defences, unit repair, effects, battle log). Loaded after `game.js`.
- Extended (locked files, flagged): `src/rules.js` (new data only; Phase 2 values untouched), `src/game.js` (faction colour, `units/effects/log` arrays, unit-tile placement check, per-item `producers`, unit spawn on queue completion, construction damage carry-over, combat tick hook), `src/assets.js`, `src/renderer.js` (units, owner markers, effects, selection ring, box), `src/input.js` (Shift-drag, right-click, hotkeys; Escape now clears units before the tile), `src/main.js`, `index.html`, `styles.css`.
- Behaviour changes to Phase 2 UI (justified by the roadmap's "infantry and vehicle production"): the generic "QUEUE TRAINING" button is replaced by per-unit TRAIN buttons. The `drill` queue item still exists in `rules.js` and `enqueue` (Phase 2 tests use it) but has no button.
- Bug fixed in locked Phase 1 code: focusing the canvas on pointer-down scrolled the page when the map was taller than the window, so clicks landed on the wrong tile. Both `canvas.focus()` calls now use `preventScroll`.
- Assets (original SVG): `assets/buildings/factory.svg`, `assets/buildings/turret.svg`, `assets/units/{rifleman,lancer,tank}.svg`. Faction ownership is shown by a coloured marker under each unit/building (green player, red hostile), not by tinting art.

## Controls
Click a unit to select; Shift-click adds or removes; Shift-drag box-selects; Q selects all units; X stops. With units selected, left-click or right-click ground to move, an enemy unit or building to attack. Escape cancels placement, then clears units, then clears the tile. On touch, tap a unit, then tap ground or an enemy; the SELECT ALL UNITS and STOP buttons replace the hotkeys.

## Acceptance criteria (roadmap Phase 3) — results
- [x] **Approved units can be produced and controlled.** Unit tests (production, spawn, orders, pathing, 8-unit group move) and headless Chromium with real mouse/keyboard input (train, select, box-select, move, attack). *Passed.*
- [x] **Combat interactions resolve consistently.** Unit tests: fixed damage and class multipliers, deterministic duel and a deterministic 60-unit battle (two identical runs give identical state), range/close-in behaviour, destruction and logging. *Passed.*
- [x] **Defensive structures perform their defined in-game roles.** Unit tests: Guard Post kills enemy units in range, ignores allies, out-of-range units and structures, and is inert while under construction. Browser: outpost posts engaged the player's army. *Passed.*
- [x] **No real-world operational instruction or weapon replication.** Original generic names and abstract numbers only. *Passed (review).*

## Regression (Phases 1 and 2)
All 15 earlier unit tests pass unchanged. In the browser: tile click/select, Escape, drag pan, build-menu placement, occupied-tile rejection without spending credits, barracks construction and completion all still work. See `session-logs/session-004.md` for the full list.

## Limitations
Real touch input, Firefox, Safari untested. Balance is unreviewed: a 3-Tank + Lancer + 2-Rifleman army loses to the outpost; about 5 tanks win. Large unit counts were only measured headlessly (60 units: ~100 ms for 800 sim ticks in Node), not for rendering cost in a browser. Several unit-test assertions are deliberately loose where they only confirm that something happened (e.g. a destruction effect or log entry exists). Units pushed by a blocked path give up after a few retries rather than negotiating. Fonts from Google Fonts did not load in the sandbox (network blocked); the page falls back to system fonts.
