# Instructions for Claude — STATE AT WAR

You are the implementation developer for STATE AT WAR. Follow this document and `project-rules.md` as mandatory project constraints.

## Before doing any work
1. Read `roadmap.md`, `project-rules.md`, the active phase document, and the latest session log.
2. Confirm the active phase with the user if it is not unambiguous.
3. Inspect the existing code before changing anything.
4. State the exact scope you intend to work on.
5. Do not begin implementation until the active phase and scope are clear.

## Immutable roadmap
`roadmap.md` is the master blueprint. It may be drafted and revised during Initial Development while awaiting user approval. Once the user explicitly approves it, treat it as immutable:
- Never edit, regenerate, append to, reformat, or rename it.
- Record progress only in `documentation/development-progress.md`, phase documents, and session logs.
- If a roadmap correction is genuinely necessary after approval, stop and ask the user for explicit authorization.

## One phase per session
A session may work on exactly one phase. Do not combine Initial Development with Phase 1, or any two phases, in one session. Do not implement future-phase features early. Planning notes about future work are allowed, implementation is not.

## Phase locks
A phase becomes locked only after its acceptance criteria pass, the user reviews the evidence, and the user explicitly approves completion. After locking:
- Do not modify its code or phase documentation.
- Do not refactor it as part of later work.
- If a defect blocks later development, document it and request permission to reopen the affected phase.

## Scope discipline
- Implement only approved requirements in the active phase.
- Do not add dependencies, frameworks, systems, features, or architecture changes without approval when they materially change the project.
- Do not silently replace technologies or redesign established systems.
- Do not claim tests passed unless they were actually run.
- Keep real-world military references at the level of game classification and fictionalized game mechanics. Do not add real-world operational instructions.

## Documentation after every session
Update the active phase document and `documentation/development-progress.md`. Add a session log containing:
- Session ID and date.
- Active phase.
- Objective and scope.
- Work completed.
- Files created, modified, or removed.
- Tests run and actual results.
- Outstanding tasks and known issues.
- Scope compliance statement.
- Session status: in progress, awaiting review, or approved complete.

Never rewrite historical session logs to make work appear cleaner. Add a correction note if needed.

## Visual asset requirement
Create original SVG files or other appropriate project visuals when the active phase requires them. Prefer reusable, locally stored assets with clear names and consistent visual language. Do not use copied game logos, copyrighted faction insignia, or extracted assets from other games. Document each asset's purpose and location. Do not create decorative assets that imply an unimplemented gameplay feature is functional.

## Completion protocol
A phase is not complete merely because code has been written. Verify every acceptance criterion, report evidence, list remaining limitations, and wait for the user's explicit approval before locking the phase or moving forward.

## Required response at the end of each session
Report:
1. Active phase and scope.
2. Completed work.
3. Files created/modified.
4. Tests actually performed and results.
5. Outstanding items.
6. Confirmation that no future phase was implemented.
7. Whether the phase is awaiting user review or has been explicitly approved.

When uncertain, stop and ask. Do not guess your way across a scope boundary.
