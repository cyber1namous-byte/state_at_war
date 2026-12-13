# Phase 2 — Base Construction and Economy

**Status:** Approved complete by the user, 2026-12-13. Locked.

The user approved Phase 2 as reported, including the proposed rule values in `src/rules.js` and the extensions to Phase 1 files listed below.

## Scope (roadmap Phase 2 bullets)
Included: headquarters, resource model and generation, building placement/validation/costs/construction progression, production-queue foundations, repair and support infrastructure, shared rule validation usable by player and AI.
Excluded: **power and supply systems** (the roadmap says "if approved"; no approval was given), units, combat, AI behavior, faction selection, persistence.

## Proposed rule values (NEED USER REVIEW)
The roadmap lists "final resource model and economy rules" and "final construction and power rules" as unresolved decisions. No values were supplied, so the numbers below are **proposed defaults** kept in one data file, `src/rules.js`, so they can be changed without touching logic.

- One resource: credits. Start 1000. Storage cap 5000, +2000 per completed Storage Depot.
- Headquarters (pre-placed, free, 2 cr/s). Supply Center 400 cr, 12 s, +5 cr/s. Storage Depot 150 cr, 6 s. Repair Facility 300 cr, 10 s, requires a finished Supply Center. Infantry Barracks 250 cr, 10 s.
- Buildings are one tile, cannot sit on water, rock or forest, cannot overlap, and must be within 8 tiles (Chebyshev) of one of the owner's buildings. Cost is charged at placement; construction then runs automatically. Income counts only completed buildings.
- Queue: a completed Barracks accepts up to 5 "Training Order" items (50 cr, 5 s each). They are timing/cost mechanics only and create no units.
- Repair: with a finished Repair Facility, a completed building below full health can be repaired at 20 hp/s for 0.5 cr/hp. Nothing damages buildings in Phase 2, so this is exercised by tests only.

## Implementation
- `src/rules.js` — data. `src/game.js` — DOM-free simulation (`createGame`, `validatePlacement`, `placeBuilding`, `enqueue`, `setRepair`, `tick`). The player UI calls these same functions; a future AI uses the same entry points with another faction id.
- UI: build menu, placement ghost (green/red), construction and health bars, credits/cap/income readout, building panel with repair and queue buttons.
- Assets: `assets/buildings/{hq,refinery,depot,repair,barracks}.svg` (original isometric blocks, 64×80, anchored to tile bottom).
- Phase 1 files extended (not redesigned): `assets.js` (loads building images), `renderer.js` (draws buildings and ghost with features, depth sorted), `input.js` (click routed through `onTile`; Escape cancels placement first), `main.js`, `index.html`, `styles.css`. These touch locked Phase 1 code; flagged for your review.

## Acceptance criteria (roadmap)
- [x] Buildings can be placed and constructed under defined rules — unit tests and headless Chromium.
- [x] Costs and resource changes are testable — unit tests.
- [x] Invalid placements are rejected consistently — unit tests (10 reason cases, no credits spent) and one in-browser case.
- [x] AI-facing interfaces use the same rules as the player — two-faction unit test; no AI exists yet.

## Limitations
Real touch input, Firefox, Safari, performance untested. On narrow screens the build menu sits below the map, so players scroll between menu and map. Rule values are unbalanced proposals. Rock/forest block building only through the validator (no pathing exists yet).
