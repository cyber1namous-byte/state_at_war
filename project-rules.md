# STATE AT WAR — Project Rules

## Product definition
STATE AT WAR is a browser-based, single-player real-time strategy game. The player competes against AI-controlled factions. The intended experience includes base construction, economy, production, strategic expansion, and real-time combat.

The game may use real-world countries as faction inspirations or faction identities. All game art, logos, faction presentation, UI, names, and mechanics must be original. Do not copy protected expression from another title.

## Runtime and infrastructure principles
- The game simulation runs client-side in the browser.
- Cloudflare Workers may serve static files.
- No database, account backend, external game API, persistent player data, or online multiplayer is currently required.
- Runtime state is held in memory unless a future approved roadmap revision changes this.
- AI opponents operate under the same core game rules as the player.

## Fair AI principle
AI factions must play the game rather than cheat:
- Same starting resource rules.
- Same construction costs.
- Same production rules.
- Same resource-generation rules.
- Same building restrictions.
- Same map access and visibility rules, unless a documented game mechanic explicitly provides otherwise.

Difficulty may change decision quality, planning, reaction speed, and strategic sophistication. It must not silently grant free resources, free units, or unrestricted construction.

## Construction model
The intended construction flow is a traditional RTS menu: choose an available building, place it on the map, and construction begins automatically after valid placement. “Cloudflare Workers” refers to the hosting technology, not NPC construction workers.

## Development governance
See `instructions.md`. The six development stages are Initial Development and Phases 1–5. Only one stage may be worked on per session. Completed stages require explicit user approval before being locked.
