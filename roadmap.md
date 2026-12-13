# STATE AT WAR — Master Roadmap

**Status: DRAFT — requires user review and explicit approval.**  
This document becomes immutable after approval. Until then, proposed details may be revised by the user.

## Product target
A browser-based, single-player RTS with AI opponents, modern-era faction themes, base construction, resource management, production facilities, military units, defensive systems, and real-time combat. The game loop runs locally in the browser; Cloudflare Workers may host static application files.

## Design principles
1. AI factions follow the same fundamental rules as the player.
2. Build systems around coherent gameplay categories, not one building per named real-world platform.
3. Separate mobile units from stationary structures.
4. Use original visual assets and original faction presentation.
5. Keep the project local-first and avoid unnecessary backend systems.
6. Do not implement features before their assigned phase.

## Proposed stage sequence

### Initial Development — Project Establishment
**Purpose:** establish the project identity, repository structure, development rules, technical baseline, and documentation.

Proposed deliverables:
- Project shell and static command-interface preview.
- Folder structure and entry point.
- Project rules and Claude instructions.
- Draft master roadmap.
- Initial SVG visual identity and placeholder theater-map assets.
- Phase documents and progress tracking.

Acceptance criteria:
- Project opens locally in a modern browser.
- Documentation structure exists.
- Roadmap is reviewed and explicitly approved by the user.
- No gameplay systems are falsely represented as implemented.

### Phase 1 — Core Foundation
**Purpose:** build the actual playable technical foundation.

Proposed scope:
- Choose and establish the approved rendering/game framework.
- Game viewport and rendering loop.
- Map representation and terrain layers.
- Camera movement and map boundaries.
- Grid or placement-coordinate model, if approved.
- Core HUD structure and selection interaction.
- Asset loading and basic input handling.

Acceptance criteria:
- A test map renders reliably.
- Camera and viewport behave as specified.
- Input and selection foundations work.
- No economy, full construction, combat, or AI systems are introduced early.

### Phase 2 — Base Construction and Economy
**Purpose:** implement the player's and AI's shared economic and construction rules.

Proposed scope:
- Headquarters/construction origin.
- Resource model and resource generation.
- Building placement, validation, costs, and construction progression.
- Power and supply systems if approved.
- Production queue foundations.
- Repair and support infrastructure.
- Shared rule validation for player and AI.

Acceptance criteria:
- Buildings can be placed and constructed under defined rules.
- Costs and resource changes are testable.
- Invalid placements are rejected consistently.
- AI-facing interfaces use the same rules as the player.

### Phase 3 — Military Production and Combat
**Purpose:** introduce military unit production and the combat simulation.

Proposed scope:
- Infantry and vehicle production.
- Ground, air, naval, artillery, and unmanned unit categories as approved.
- Unit selection and movement.
- Combat resolution and damage model at game abstraction level.
- Destruction, repair, and battlefield feedback.
- Stationary defensive installations.

Acceptance criteria:
- Approved units can be produced and controlled.
- Combat interactions resolve consistently.
- Defensive structures perform their defined in-game roles.
- No real-world operational instruction or weapon replication is included.

### Phase 4 — AI Opponents
**Purpose:** make AI factions independently play the same game.

Proposed scope:
- AI base planning and construction.
- Economy and resource management.
- Production decisions.
- Expansion and defense priorities.
- Attack/defense decision-making at game level.
- Difficulty profiles based on decision quality, not rule-breaking.

Acceptance criteria:
- AI factions build and manage bases using the same rules.
- AI resource accounting is fair and inspectable.
- AI can produce and control units.
- Difficulty changes behavior rather than granting hidden advantages.

### Phase 5 — Integration and Refinement
**Purpose:** complete integration, testing, balancing, and release preparation.

Proposed scope:
- Cross-system integration.
- Performance and memory optimization.
- UI/UX refinement.
- Balance passes.
- Regression testing.
- Accessibility and responsive layout checks.
- Packaging and Cloudflare static hosting preparation.

Acceptance criteria:
- Full single-player match flow works.
- Core systems pass regression tests.
- Performance issues are documented and addressed.
- Release build and deployment instructions are verified.

## Proposed building and production catalog

This is a planning catalog, not a finalized balance sheet or implementation authorization.

### Command and economy
- Headquarters / construction yard.
- Power generation facility.
- Advanced power facility.
- Resource refinery / supply center.
- Supply depot / storage.
- Research center.
- Repair and maintenance facility.
- Communications center.

### Production facilities
1. Infantry barracks — infantry and personnel.
2. Vehicle factory — general ground vehicles.
3. Armored vehicle factory — tanks and heavy armored platforms.
4. Artillery factory — conventional and self-propelled artillery.
5. Rocket artillery production — mobile rocket-artillery units.
6. Aircraft factory — fixed-wing aircraft.
7. Helicopter facility — rotary-wing aircraft.
8. Naval shipyard — naval vessels.
9. Missile systems facility — strategic and specialized missile-system game units.
10. Drone production facility — unmanned aircraft and support drones.
11. Military equipment facility — specialized support and reconnaissance equipment.

Facilities should have coherent catalogs and unlocks. Avoid creating a separate factory for every named platform.

### Stationary defensive and support installations
- Area air-defense installation.
- Short-range air-defense installation.
- Point-defense installation.
- Counter-rocket defense installation.
- Strategic missile-defense installation.
- Counter-drone installation.
- Coastal defense installation.
- Defensive radar / sensor station.
- Electronic support or disruption station.
- Integrated defense complex.

These are stationary structures. Mobile systems belong in the relevant vehicle, artillery, or specialized production catalog.

### Example real-world reference classifications
References are for broad category recognition only:
- HIMARS-like reference: mobile rocket artillery unit; offensive mobile unit, not a defensive building.
- Patriot-like reference: air and missile defense.
- CIWS-like reference: close-in point defense.
- THAAD-like reference: high-altitude ballistic missile defense.
- NASAMS-like reference: air defense.
- Iron Dome-like reference: short-range rocket and missile defense.
- C-RAM-like reference: counter-rocket, artillery, and mortar defense.

The game should use abstracted, original statistics and behavior. Do not reproduce real-world operational procedures, technical specifications, or tactical employment.

## Unresolved decisions requiring user approval
- Final technology/rendering stack.
- Final faction roster and faction-specific identities.
- Final resource model and economy rules.
- Final construction and power rules.
- Final production facility roster.
- Final defensive structure roster.
- Unit catalog and game abstractions.
- Map scale, match duration, and victory conditions.
- Final phase acceptance criteria and any phase scope changes.
