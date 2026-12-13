/* Phase 5: match flow. DOM-free so the browser and the tests drive exactly the same code.
   A match is one player faction against 1-3 AI factions on the test map (with fords) in a free-for-all.
   A faction is eliminated when it has no buildings left; its remaining units are disbanded.
   The player wins when every AI faction is eliminated and loses when the player faction is eliminated. */
(function (SAW) {
  "use strict";
  const STARTS = [{ c: 6, r: 6 }, { c: 24, r: 6 }, { c: 6, r: 26 }, { c: 26, r: 26 }];
  const IDS = ["player", "hostile", "hostile2", "hostile3"]; // "hostile" keeps the Phase 3/4 id for the first opponent
  const R = () => SAW.RULES;

  /* Sanitises setup options; unknown values fall back to defaults instead of throwing. */
  function normalise(options = {}) {
    const player = R().factions[options.player] ? options.player : "aurelian";
    const n = Math.round(Number(options.opponents));
    const opponents = Number.isFinite(n) ? Math.min(3, Math.max(1, n)) : 1;
    const difficulty = SAW.ai.LEVELS[options.difficulty] ? options.difficulty : "normal";
    return { player, opponents, difficulty };
  }

  /* Opponents take the other factions in roster order, so every faction in a match is different. */
  function opponentTypes(player, count) {
    const others = R().factionOrder.filter((k) => k !== player);
    return Array.from({ length: count }, (_, i) => others[i % others.length]);
  }

  function create(options) {
    const cfg = normalise(options), ids = IDS.slice(0, 1 + cfg.opponents), starts = {}, types = {};
    const foes = opponentTypes(cfg.player, cfg.opponents);
    ids.forEach((id, i) => { starts[id] = STARTS[i]; types[id] = i === 0 ? cfg.player : foes[i - 1]; });
    const game = SAW.game.createGame(SAW.map.createMap({ fords: true }), ids, starts, { types });
    const ais = ids.slice(1).map((id) => SAW.ai.create(game, id, cfg.difficulty));
    return { config: cfg, game, player: "player", ais, result: null };
  }

  /* Removes a faction that has no buildings: units disband with an explosion, the queue is cleared. */
  function eliminate(game, id) {
    const f = game.factions[id];
    f.eliminated = true; f.queue = [];
    for (const u of game.units.filter((x) => x.owner === id)) {
      const p = SAW.combat.position(u);
      game.effects.push({ age: 0, kind: "boom", c: p.c, r: p.r, ttl: R().effectLifetime.boom, big: false });
    }
    game.units = game.units.filter((u) => u.owner !== id);
    game.log.push({ time: game.time, owner: id, text: `${f.name} eliminated.`, name: "Faction eliminated" });
    while (game.log.length > R().logLimit) game.log.shift();
  }

  function summary(m) {
    return Object.values(m.game.factions).map((f) => ({ id: f.id, name: f.name, type: f.type, eliminated: f.eliminated, spent: Math.round(f.spent),
      unitsLost: f.stats.unitsLost, buildingsLost: f.stats.buildingsLost, unitsKilled: f.stats.unitsKilled, buildingsKilled: f.stats.buildingsKilled }));
  }

  function check(m) {
    const g = m.game;
    for (const id of Object.keys(g.factions)) if (!g.factions[id].eliminated && !SAW.game.own(g, id).length) eliminate(g, id);
    const rivals = Object.keys(g.factions).filter((id) => id !== m.player);
    let outcome = null;
    if (g.factions[m.player].eliminated) outcome = "defeat";
    else if (rivals.every((id) => g.factions[id].eliminated)) outcome = "victory";
    if (outcome) m.result = { outcome, time: g.time, factions: summary(m) };
  }

  /* One simulation step: AI decisions, then the shared rules, then victory checks. Does nothing after the match ends. */
  function step(m, dt) {
    if (m.result) return m.result;
    for (const ai of m.ais) SAW.ai.tick(m.game, ai, dt);
    SAW.game.tick(m.game, dt);
    check(m);
    return m.result;
  }

  SAW.match = { STARTS, IDS, normalise, opponentTypes, create, step, check };
})(globalThis.SAW = globalThis.SAW || {});
