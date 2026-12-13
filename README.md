# STATE AT WAR

A browser-based, single-player RTS. Current build: Phase 5, approved (Phases 1–5 locked).

## Run locally
No build step or package installation is required. Open `index.html` in a modern browser, or serve this folder with any static file server.

## Current scope
Isometric test map, camera panning (drag, WASD, arrows) and tile selection (click or tap, Escape clears). Phase 2 adds credits and income, an HQ, building placement and construction, a production queue and repair. Phase 3 adds ground units (Rifleman, Lancer, Light Tank) built at the Infantry Barracks and new Vehicle Factory, unit selection and movement, combat, destruction, unit repair, a Guard Post defence, and an AI opponent (Phase 4; Easy, Normal or Hard) that replaces the Phase 3 test outpost. Phase 5 adds four proposed factions (Aurelian Republic, Vostrian Dominion, Meridian Compact, Kestrel Alliance), a match setup dialog (faction, 1–3 opponents, difficulty), elimination with victory and defeat, pause, result screen, performance and accessibility work, and Cloudflare static hosting files. No power/supply or air/naval/artillery/unmanned units.

Controls: P pauses. Click or Shift-click units, Shift-drag to box-select, Q selects all, X stops; with units selected, click or right-click to move or attack. Escape cancels placement, then clears units, then clears the tile.

Unit tests (optional, needs Node 18+): `node --test tests/*.test.js`. Optional extras: `node tests/balance.js` and `python3 tests/browser/smoke.py`.

Hosting: see `DEPLOY.md` (browser-only steps).

## Hosting
Cloudflare may serve the static application (`wrangler.jsonc`, `_headers`). The game simulation is intended to run locally in the player's browser. No database, persistent account system, external game API, or online multiplayer is part of the current design.

## Important files
- `roadmap.md` — master development blueprint; do not modify after user approval.
- `instructions.md` — mandatory working instructions for Claude.
- `project-rules.md` — project governance and scope controls.
- `documentation/` — phase definitions, progress, and session records.
- `assets/` — original SVG visuals.
- `src/main.js` — application entry point; other modules sit beside it in `src/`.

## Art sets
`src/asset-config.js` selects the art: `assets-v2-5d` (2.5D, current) or `assets` (original). To roll back, set `SAW.ASSET_ROOT = "assets"`; `assets-v2-5d/` can then be deleted.
