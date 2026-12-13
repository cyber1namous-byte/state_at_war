# Phase 5 — Integration and Refinement

**Status:** Approved complete by the user, 2026-12-13. Locked. (Renamed from `phase-5.md` after approval.)

Starting point: the approved Phase 4 baseline (`STATE-AT-WAR-phase-4-done.zip`). Phase 4 housekeeping was checked and is intact (`phase-4-done.md` exists; `development-progress.md` points to it; `session-005.md` keeps its historical wording plus its approval addendum).

## Scope used
The Phase 5 document was a stub, so scope is the Phase 5 section of `roadmap.md` plus the user's assignment for this session, which adds **additional factions** and "other missing Phase 5 elements".
- The roadmap lists the final faction roster as an unresolved decision for the user. **No roster existed anywhere in the project** (before this phase a "faction" was only an id and a colour). The four factions below are therefore **proposals that need your review**.
- Nothing from outside Phase 5 was built: no power/supply, no air/naval/artillery/unmanned units, no new buildings or units, no saves, no multiplayer.

## What was added or changed

### 1. Factions (new)
Four original, fictional factions in `RULES.factions` (`src/rules.js`). A faction changes **only multipliers**, listed in the setup dialog, and the multipliers apply identically whether the player or an AI controls it (fair-AI principle).

| Faction | Colour | Strength | Cost |
|---|---|---|---|
| Aurelian Republic | green | none (baseline, exactly the Phase 2–4 numbers) | none |
| Vostrian Dominion | red | +15% unit health | −10% unit speed |
| Meridian Compact | blue | +8% income, −10% construction time | −8% unit health |
| Kestrel Alliance | amber | +12% unit speed, −10% training time | −6% structure health |

- Engine support is in `src/game.js` (`mod`, `buildingCost`, `itemCost`, `itemTime`, `buildTimeOf`, `maxHpOf`) and `src/combat.js` (unit health, speed, damage). The engine also understands `buildingCost`, `unitCost`, `unitDamage` multipliers; no faction uses them yet.
- A game created without faction types (all Phase 1–4 code and tests) has every multiplier at 1 and behaves as before; a test checks that untyped and Aurelian games are identical.
- Original emblems: `assets/factions/{aurelian,vostrian,meridian,kestrel}.svg` (shown in the setup dialog and the Command panel). They are interface art only; ownership on the map is still shown by the coloured marker.
- **Numbers were tuned with AI-versus-AI duels** (`node tests/balance.js normal|hard`, see below). They are proposals, not final balance.

### 2. Match flow (new, `src/match.js`)
- Setup dialog: choose faction, 1–3 opponents, difficulty (Easy/Normal/Hard). Opponents always get different factions from each other and from you. URL options `?faction=`, `?opponents=`, `?difficulty=` pre-fill the dialog (the Phase 4 `?difficulty=` link still works).
- Free-for-all: every AI also fights the other AIs.
- **Elimination:** a faction with no buildings left is eliminated and its units disband. **Victory:** every opponent eliminated. **Defeat:** your faction eliminated (a simultaneous elimination counts as defeat). The simulation stops at the end and the result dialog shows time and per-faction losses, kills and credits spent.
- Pause (P or button), New Match (button), View Map after a result.
- Map: `createMap({ fords: true })` adds two sand crossings over the river. The plain map had no land route between north and south, which made 3–4 faction matches impossible. `createMap()` without options is byte-identical to Phase 1 (tested by fingerprint). Start positions: (6,6), (24,6), (6,26), (26,26). The first opponent keeps the id `hostile` and position (24,6) from Phases 3–4.

### 3. Performance and memory
Measured in Node, 4 factions, Hard AI, 10 simulated minutes (~34 units at peak):

| | Phase 4 code | Phase 5 |
|---|---|---|
| Average simulation step | 0.192 ms | 0.082 ms |
| Worst single step | 46 ms | 16 ms |

Changes: AI placement no longer scans the whole map when it cannot afford or unlock the building and only searches near its own buildings; terrain blocked-grid cached once per map; pathfinding is A* instead of Dijkstra; at most 4 path searches per tick so a big group order is spread over a few ticks (units wait at most a few ticks before moving). Log and effects were already capped. Rendering cost in a real browser was **not** profiled, only that the page runs without errors.

### 4. UI/UX and accessibility
- Setup and result dialogs (`role="dialog"`, focus moved in and restored, page behind is `inert`), skip link, screen-reader announcements for match start, pause, eliminations and result, `<noscript>` message.
- Minimum text size raised from 8–10 px to 11 px; focus outlines everywhere; 44 px touch targets on coarse pointers; `prefers-reduced-motion` (explosions stop pulsing, no transitions); forced-colors outlines.
- Layout fills the window on wide screens so the map is not pushed down by the side panels; phone toolbar and top bar no longer overlap. Checked at 1366, 768 and 390 px: no horizontal overflow.
- Panels: faction card, match timer/difficulty, one block per opponent, updated development status. "Faction selection planned for a later phase" text removed.
- Fonts: the Google Fonts `@import` was removed so the game needs no network; the page uses the named fonts only if installed, otherwise standard fallbacks (the look differs slightly from earlier builds).

### 5. Packaging and hosting preparation
`wrangler.jsonc` (static assets only), `.assetsignore`, `_headers` (security headers, CSP allowing only the site's own files, cache rules) and `DEPLOY.md` (browser-only steps: dashboard upload or Git connection; no command line). The game was verified running under the exact shipped CSP with no violations and no external requests.

## Acceptance criteria (roadmap Phase 5)
| Criterion | Result |
|---|---|
| Full single-player match flow works | **Passed** (unit tests for setup, elimination, victory, defeat, frozen result; browser: setup → play → victory and defeat dialogs → new match; real mouse building, training, selection, moving, box select) |
| Core systems pass regression tests | **Passed**: 60 unit tests (43 Phase 1–4 unchanged + 17 new), 41 browser checks |
| Performance issues documented and addressed | **Passed with limits**: see table; browser rendering not profiled; no low-end device testing |
| Release build and deployment instructions verified | **Partly verified**: files present, served locally under shipped headers, no external requests, no console errors. **Actual Cloudflare publishing unverified** (no network access here) |
| Balance passes | **Done, limited**: AI-vs-AI only; balance against human play untested |
| Accessibility and responsive checks | **Partly verified**: automated checks and viewport screenshots; no screen reader, real touch device, Firefox or Safari testing |

## Balance evidence (`node tests/balance.js`)
AI-vs-AI duels, every pairing from both start sides, 900 s limit. Most duels do not finish (AIs defend well), so the table counts "ahead" as a win or a lead of more than 10% in remaining structure and unit health.
- **Normal:** Aurelian 0 ahead / 0 behind; Vostrian 0 / 0; Meridian 1 / 0; Kestrel 0 / 1. Kestrel is the weakest (net lead score −1.26), the rest within ±1.1.
- **Hard:** Aurelian 0 / 1; Vostrian 1 / 0; Meridian 2 / 2; Kestrel 1 / 1.
- Before tuning (Meridian +12% income, −12% construction time; Kestrel −12% structure health) Meridian led in 4 of 6 Hard duels and Kestrel trailed in 3 of 6; the values above are the retuned ones.
- Difficulty: an AI stand-in for the player (Normal) beats Easy at 528 s; Normal vs Normal and Normal vs Hard stall. An idle player is wiped out at 285 s (Easy), 205 s (Normal), 172 s (Hard), against 283/204/172 s measured in Phase 4, so Phase 4 behaviour is preserved.

## Changes to locked Phase 1–4 files (need your sign-off)
`src/map.js` (optional `fords`), `src/rules.js` (faction data only; no Phase 2–4 value changed), `src/game.js` (faction multipliers, `spent` and stats, faction-aware prices), `src/combat.js` (multipliers, kill/loss stats, terrain cache, A*, planning budget), `src/ai.js` (faction-aware prices, cheaper placement search), `src/renderer.js` (reduced motion), `src/main.js` (rewritten around match setup; behaviour of orders, selection, placement unchanged), `index.html`, `styles.css`, `README.md`. `roadmap.md`, `instructions.md`, `project-rules.md`, `phase-1..4-done.md` and sessions 001–005 are untouched.

## Known limitations
- Faction roster and every multiplier are proposals. No faction-specific units or buildings (not approved).
- Colour-only ownership on the map (green/red/blue/amber plus a marker); no colour-blind pattern or letter yet.
- The canvas cannot place buildings or select tiles by keyboard alone (camera pan and Q/X/P keys work). Not screen-reader navigable beyond announcements.
- Free-for-all can stall: with several Hard AIs and an idle player, no one may finish within 15 minutes.
- No save/load, fog of war, supply or power (not approved).
- Firefox, Safari, real touch devices untested.
