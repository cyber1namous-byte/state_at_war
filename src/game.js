/* Simulation core: factions, economy, placement, construction, queues, repair (Phase 2);
   unit spawning from queues and the combat tick hook (Phase 3, see combat.js).
   Pure logic with no DOM, so the player UI and any future AI call the exact same functions. */
(function (SAW) {
  "use strict";
  const R = () => SAW.RULES;
  const BLOCKED_GROUND = new Set(["water"]);
  const BLOCKED_FEATURE = new Set(["rock", "forest"]);

  const FACTION_COLORS = ["#78b99a", "#d96b6b", "#6fa0d8", "#d8b25f"]; // display only
  const terrainBlocked = (game, c, r) =>
    BLOCKED_GROUND.has(game.data.ground[r][c]) || BLOCKED_FEATURE.has(game.data.feature[r][c]);

  /* Phase 5: a faction may have a type (a key of RULES.factions). Its multipliers apply identically whoever
     controls it. Games created without types behave exactly as in Phases 2-4 (every multiplier is 1). */
  const mod = (game, owner, key) => {
    const f = game.factions[owner];
    return (f && f.mods && f.mods[key]) || 1;
  };
  const buildingCost = (game, owner, type) => Math.round(R().buildings[type].cost * mod(game, owner, "buildingCost"));
  const itemCost = (game, owner, item) => Math.round(R().queueItems[item].cost * mod(game, owner, "unitCost"));
  const itemTime = (game, owner, item) => R().queueItems[item].time * mod(game, owner, "trainTime");
  const buildTimeOf = (game, owner, type) => R().buildings[type].buildTime * mod(game, owner, "buildTime");
  const maxHpOf = (game, owner, type) => Math.round(R().buildings[type].hp * mod(game, owner, "structureHp"));

  function createGame(data, factionIds = ["player"], starts = {}, options = {}) {
    const game = { data, time: 0, nextId: 1, buildings: [], units: [], effects: [], log: [], factions: {} };
    const types = options.types || {};
    factionIds.forEach((id, i) => {
      const kind = types[id] && R().factions[types[id]] ? types[id] : null, fdef = kind ? R().factions[kind] : null;
      game.factions[id] = { id, credits: R().startingCredits, queue: [], color: fdef ? fdef.color : FACTION_COLORS[i % FACTION_COLORS.length],
        type: kind, name: fdef ? fdef.name : id, mods: fdef ? fdef.mods : {}, spent: 0, eliminated: false,
        stats: { unitsLost: 0, buildingsLost: 0, unitsKilled: 0, buildingsKilled: 0 } };
      const at = starts[id] || { c: 6 + i * 12, r: 6 + i * 12 };
      const res = placeBuilding(game, id, "hq", at.c, at.r, { free: true });
      if (!res.ok) throw new Error(`HQ for ${id} cannot be placed: ${res.reason}`);
    });
    return game;
  }

  const own = (game, id) => game.buildings.filter((b) => b.owner === id);
  const done = (game, id, type) => own(game, id).some((b) => b.type === type && b.state === "done");
  const occupant = (game, c, r) => game.buildings.find((b) => b.c === c && b.r === r) || null;
  const creditCap = (game, id) =>
    R().creditCap + R().depotCapBonus * own(game, id).filter((b) => b.type === "depot" && b.state === "done").length;

  /* validate returns { ok:true } or { ok:false, reason } using stable reason codes. */
  function validatePlacement(game, owner, type, c, r, opts = {}) {
    const def = R().buildings[type], f = game.factions[owner];
    if (!f) return { ok: false, reason: "unknown-faction" };
    if (!def) return { ok: false, reason: "unknown-type" };
    if (!opts.free && !def.buildable) return { ok: false, reason: "not-buildable" };
    if (!Number.isInteger(c) || !Number.isInteger(r) || !SAW.map.inside(c, r)) return { ok: false, reason: "out-of-bounds" };
    if (BLOCKED_GROUND.has(game.data.ground[r][c])) return { ok: false, reason: "bad-terrain" };
    if (BLOCKED_FEATURE.has(game.data.feature[r][c])) return { ok: false, reason: "blocked-feature" };
    if (occupant(game, c, r)) return { ok: false, reason: "occupied" };
    if (game.units.some((u) => (u.c === c && u.r === r) || (u.to && u.to.c === c && u.to.r === r))) return { ok: false, reason: "occupied" };
    if (!opts.free) {
      if (def.requires && !done(game, owner, def.requires)) return { ok: false, reason: "missing-requirement" };
      const near = own(game, owner).some((b) => Math.max(Math.abs(b.c - c), Math.abs(b.r - r)) <= R().maxBuildDistance);
      if (!near) return { ok: false, reason: "too-far" };
      if (f.credits < buildingCost(game, owner, type)) return { ok: false, reason: "insufficient-credits" };
    }
    return { ok: true };
  }

  function placeBuilding(game, owner, type, c, r, opts = {}) {
    const v = validatePlacement(game, owner, type, c, r, opts);
    if (!v.ok) return v;
    const def = R().buildings[type];
    const cost = buildingCost(game, owner, type), maxHp = maxHpOf(game, owner, type);
    if (!opts.free) { game.factions[owner].credits -= cost; game.factions[owner].spent += cost; }
    const b = { id: game.nextId++, owner, type, c, r, hp: opts.free ? maxHp : 1, maxHp,
      state: opts.free ? "done" : "building", progress: opts.free ? def.buildTime : 0, repairing: false };
    game.buildings.push(b);
    return { ok: true, building: b };
  }

  function enqueue(game, owner, producerId, item) {
    const f = game.factions[owner], p = game.buildings.find((b) => b.id === producerId), def = R().queueItems[item];
    if (!f || !p || p.owner !== owner) return { ok: false, reason: "bad-producer" };
    if (!def) return { ok: false, reason: "unknown-item" };
    if (p.state !== "done" || !R().queueProducers.includes(p.type)) return { ok: false, reason: "bad-producer" };
    if (def.producers && !def.producers.includes(p.type)) return { ok: false, reason: "bad-producer" };
    if (f.queue.filter((q) => q.producer === p.id).length >= R().queueLimit) return { ok: false, reason: "queue-full" };
    const cost = itemCost(game, owner, item);
    if (f.credits < cost) return { ok: false, reason: "insufficient-credits" };
    f.credits -= cost; f.spent += cost;
    f.queue.push({ producer: p.id, item, progress: 0 });
    return { ok: true };
  }

  function setRepair(game, owner, buildingId, on) {
    const b = game.buildings.find((x) => x.id === buildingId);
    if (!b || b.owner !== owner) return { ok: false, reason: "bad-target" };
    if (b.state !== "done") return { ok: false, reason: "not-complete" };
    if (on && !done(game, owner, "repair")) return { ok: false, reason: "missing-requirement" };
    if (on && b.hp >= b.maxHp) return { ok: false, reason: "full-health" };
    b.repairing = !!on;
    return { ok: true };
  }

  function tick(game, dt) {
    game.time += dt;
    for (const id of Object.keys(game.factions)) {
      const f = game.factions[id];
      // Income comes only from completed buildings and respects the storage cap.
      const income = own(game, id).filter((b) => b.state === "done").reduce((s, b) => s + R().buildings[b.type].income, 0) * mod(game, id, "income");
      f.credits = Math.min(creditCap(game, id), f.credits + income * dt);
      // Construction progresses automatically after valid placement.
      const buildRate = 1 / mod(game, id, "buildTime");
      for (const b of own(game, id)) {
        if (b.state !== "building") continue;
        const def = R().buildings[b.type];
        // `progress` counts base seconds (0..def.buildTime); a faction's buildTime multiplier changes how fast it fills.
        b.progress = Math.min(def.buildTime, b.progress + dt * buildRate);
        // Damage taken while under construction (Phase 3) is carried over; undamaged buildings behave as in Phase 2.
        const lost = b.damageTaken || 0, raw = Math.round(b.maxHp * b.progress / def.buildTime);
        b.hp = lost ? raw - lost : Math.max(1, raw);
        if (b.progress >= def.buildTime) { b.state = "done"; b.hp = b.maxHp - lost; }
      }
      // Each producer works on its oldest queued item.
      const seen = new Set(), trainRate = 1 / mod(game, id, "trainTime");
      for (const q of f.queue) {
        if (seen.has(q.producer)) continue;
        seen.add(q.producer);
        q.progress = Math.min(R().queueItems[q.item].time, q.progress + dt * trainRate);
      }
      // A finished unit order leaves the queue when its unit appears. If no free tile is near the
      // producer the order waits at 100% and keeps blocking that producer's queue.
      f.queue = f.queue.filter((q) => {
        const def = R().queueItems[q.item];
        if (q.progress < def.time) return true;
        if (!def.unit) return false;
        const producer = game.buildings.find((b) => b.id === q.producer);
        if (!producer) return false;
        return !(SAW.combat && SAW.combat.spawnNear(game, id, producer, def.unit).ok);
      });
      // Repairs cost credits per hit point and stop when funds run out.
      for (const b of own(game, id)) {
        if (!b.repairing) continue;
        const want = Math.min(b.maxHp - b.hp, R().repairRatePerSecond * dt);
        const afford = Math.min(want, f.credits / R().repairCostPerHp);
        b.hp += afford; f.credits -= afford * R().repairCostPerHp;
        if (b.hp >= b.maxHp - 1e-9) { b.hp = b.maxHp; b.repairing = false; }
      }
    }
    // Units, combat and defensive structures (Phase 3).
    if (SAW.combat) SAW.combat.tick(game, dt);
  }

  SAW.game = { createGame, validatePlacement, placeBuilding, enqueue, setRepair, tick, creditCap, own, terrainBlocked,
    mod, buildingCost, itemCost, itemTime, buildTimeOf, maxHpOf };
})(globalThis.SAW = globalThis.SAW || {});
