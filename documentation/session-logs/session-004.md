# Session 004 — Military Production and Combat

**Date:** 2026-12-13
**Active phase:** Phase 3
**Status:** Approved complete

## Objective and scope
Implement Phase 3 from the approved Phase 2 baseline, using the roadmap's Phase 3 bullets (the Phase 3 document was only a stub). Categories the roadmap leaves "as approved" were restricted to infantry and ground vehicles; air, naval, artillery, unmanned, power and supply were not implemented. Scope details and proposed numbers are in `phases/phase-3.md`.

## Housekeeping check
Phase 2 post-approval housekeeping was already intact: `phases/phase-2-done.md` exists, `development-progress.md` points to it, and no live document refers to `phase-2.md` (only historical session 003 text, which was not edited). The index.html footer no longer said "PENDING APPROVAL" for Phase 2; it now says it for Phase 3.

## Work completed
- Rules data for two buildings, three units, combat numbers (additive to `src/rules.js`).
- `src/combat.js`: spawning, pathfinding, move/attack/stop orders, combat, Guard Post defence, unit repair, effects and battle log.
- `src/game.js` integration: unit spawn on queue completion, per-item producers, unit-tile placement check, construction damage carry-over, combat tick hook, faction colours.
- Original SVGs for the Vehicle Factory, Guard Post and three units.
- Renderer (units, owner markers, tracers, explosions, selection ring, box), input (Shift-drag, right-click, Q/X), HUD (training buttons, selected units, ARMY button, battle log), test opponent outpost with no AI.
- Documentation: `phases/phase-3.md`, `development-progress.md`, `README.md`, this log.

## Files
- **Created:** `src/combat.js`, `assets/buildings/factory.svg`, `assets/buildings/turret.svg`, `assets/units/rifleman.svg`, `assets/units/lancer.svg`, `assets/units/tank.svg`, `tests/phase3.test.js`, `documentation/session-logs/session-004.md`.
- **Modified:** `src/rules.js`, `src/game.js`, `src/assets.js`, `src/renderer.js`, `src/input.js`, `src/main.js`, `index.html`, `styles.css`, `README.md`, `documentation/phases/phase-3.md`, `documentation/development-progress.md`. (Locked Phase 1/2 code files among these need your sign-off; reasons are in `phases/phase-3.md`.)
- **Removed:** none.
- **Not touched:** `roadmap.md`, `instructions.md`, `project-rules.md`, `phase-1-done.md`, `phase-2-done.md`, sessions 001-003, `phase-4.md`, `phase-5.md`.

## Tests (actual results)
- `node --test tests/*.test.js`: **36 passed, 0 failed** (4 Phase 1, 11 Phase 2 unchanged, 21 Phase 3). A 60-unit, 800-tick battle took about 100-120 ms in Node.
- Headless Chromium from `file://` (Playwright, ad-hoc script, **not included in the project**), real mouse and keyboard events, 1366x850 and 390x800: **32 checks, 0 failed**. Covered: Phase 1 tile select / Escape / drag pan; Phase 2 build placement, occupied-tile rejection with no credits spent, barracks completion; Phase 3 training buttons per producer, queue rows, unit production, Vehicle Factory and Guard Post placement, click select, Q select-all, Escape, Shift-drag box select, right-click and left-click move (8 units on 8 distinct tiles), right-click attack on an enemy building, tracer and explosion effects, battle log entries; no script errors; no horizontal overflow on the phone width (the phone run only checks layout, build buttons and outpost presence, not touch input).
- Failures found and fixed during the session (not hidden): my first Phase 3 test run failed 7 of 21 because of bad test coordinates (rock/forest tiles), a test that shot its own unit, and a wrong repair-cost assertion, all in the tests, not the game; the first browser run exposed a real defect, canvas focus scrolling the page so clicks hit the wrong tile (fixed with `preventScroll`); the first outpost had 3 Guard Posts and beat the demo army, so one post was removed.

## Outstanding / known issues
Real touch input, Firefox, Safari untested. Rendering performance with many units untested in a browser. Balance unreviewed. All rule numbers are proposals. Outpost has no AI by design. Some Phase 3 test assertions are loose (see `phases/phase-3.md`). Google Fonts did not load in the sandbox (network blocked), so the browser runs used fallback fonts.

## Scope compliance
No Phase 4 or later feature was implemented: no AI decision-making (the outpost never builds, trains or attacks), no victory conditions. No unapproved unit categories, power or supply. Roadmap not modified.

## Session status
Awaiting user review. Phase 3 is **not** declared accepted or locked, `phase-3.md` was not renamed, and the ZIP is named `STATE-AT-WAR-phase-3-PENDING-APPROVAL.zip`.

## Approval addendum (2026-12-13)
The user approved Phase 3 after review. Session status: approved complete. `phases/phase-3.md` was renamed to `phases/phase-3-done.md` and the review ZIP was renamed `STATE-AT-WAR-phase-3-done.zip`. The footer in `index.html` no longer says "(PENDING APPROVAL)". No logic changed.
