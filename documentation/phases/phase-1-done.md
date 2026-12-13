# Phase 1 — Core Foundation

**Status:** Approved complete by the user, 2026-12-13. Locked.

Known untested at approval: real touch input, Firefox, Safari, performance, asset-failure message.

## Approved decisions (2026-12-13)
- Scope: the Phase 1 bullets in `roadmap.md`.
- Canvas 2D with plain JavaScript, no dependencies or build step.
- Isometric tile grid.

## Implementation
32×32 test map (64×32 px diamonds), ground and feature layers, clamped camera, drag and keyboard panning, hover and tile selection, SVG tile loading with an error message, HUD readouts.

## Acceptance criteria
- [x] Test map renders (headless Chromium, `file://`).
- [x] Camera and viewport behavior work (unit and browser tests).
- [x] Input and selection work with mouse and keyboard. Touch is unverified.
- [x] No economy, construction, combat or AI systems.
