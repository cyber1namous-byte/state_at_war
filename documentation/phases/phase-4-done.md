# Phase 4 — AI Opponents

**Status:** Approved complete by the user, 2026-12-13. Locked.

## Scope
This file was a stub, so scope is the Phase 4 section of `roadmap.md`: one AI opponent that builds, manages its economy, produces, expands, defends and attacks, with three difficulties. No new units, buildings, victory conditions, fog of war or other Phase 5 work.

## Implementation
- `src/ai.js` uses only `placeBuilding`, `enqueue`, `setRepair` and `orderAttack`; it never uses `free`.
- The Phase 3 test outpost is replaced: the AI starts with an HQ and 1000 credits, like the player.
- Changes to locked shared files (need sign-off): `src/main.js`, `index.html`, `README.md`. Simulation files are unchanged.
- "Expansion" means growing the base (extra Supply Centers, posts, second factory on Hard) within the normal build distance.

## Proposed difficulty values (need review)
| | Easy | Normal | Hard |
|---|---|---|---|
| Decision interval (s) | 4 | 2 | 0.75 |
| Earliest attack (s) / wave size | 260 / 6 | 170 / 6 | 140 / 8 |
| Behaviour | small build plan, attacks nearest | adds factory and repair, fights units en route | larger economy, counters vehicles, queues 2, targets economy first |

## Acceptance criteria (roadmap)
- Builds and manages bases by the same rules: **passed** (unit tests).
- Resource accounting fair and inspectable: **passed** (tests; HUD shows AI credits and total spent).
- Produces and controls units: **passed** (tests).
- Difficulty changes behaviour, not advantages: **passed** (same rules and start; values above).

## Evidence and limitations
- `node --test tests/*.test.js`: 43 passed, 0 failed (36 Phase 1–3 unchanged, 7 Phase 4).
- Headless Chromium, 1366 and 390 px: difficulty switch, AI HUD, build button, no script errors, no horizontal overflow. This was a short smoke run; the Phase 3 mouse-interaction script is not in the project and was not repeated.
- Against a player who does nothing, the base is wiped out at about 283 s (Easy), 204 s (Normal), 172 s (Hard). Balance against a real player is untested.
- One AI faction only. No victory screen; a wiped-out side just stops. Touch, Firefox and Safari untested.
