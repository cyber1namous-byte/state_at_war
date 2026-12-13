/* Phase 4: AI opponents (Phase 5: costs come from the faction-aware helpers, so any faction is paid for at its own prices). DOM-free. The AI acts ONLY through the same functions the player uses
   (placeBuilding, enqueue, setRepair, orderAttack), never with { free: true }, and never edits credits or HP.
   Difficulty changes decisions and reaction time only. All numbers are proposals awaiting review. */
(function (SAW) {
  "use strict";
  const LEVELS = {
    easy:   { name: "Easy",   think: 4,   wave: 6, firstAttack: 260, queue: 1, counter: false, priority: false, focus: false,
              plan: ["refinery", "barracks", "turret"] },
    normal: { name: "Normal", think: 2,   wave: 6, firstAttack: 170, queue: 1, counter: false, priority: false, focus: true,
              plan: ["refinery", "barracks", "refinery", "turret", "factory", "repair"] },
    hard:   { name: "Hard",   think: 0.75, wave: 8, firstAttack: 140, queue: 2, counter: true,  priority: true,  focus: true,
              plan: ["refinery", "barracks", "refinery", "turret", "factory", "repair", "refinery", "turret", "depot", "factory"] }
  };
  const G = () => SAW.game, C = () => SAW.combat, R = () => SAW.RULES;
  const dist = (a, b) => Math.hypot(a.c - b.c, a.r - b.r);
  const nearest = (from, list) => list.slice().sort((a, b) => dist(from, a) - dist(from, b) || a.id - b.id)[0];

  function create(game, owner, level = "normal") {
    if (!game.factions[owner]) throw new Error("unknown faction " + owner);
    const key = LEVELS[level] ? level : "normal";
    return { owner, level: key, timer: 0, wave: [], stance: "BUILDING", spent: 0, built: 0, trained: 0 };
  }
  /* Runs a player action and records exactly what the game charged for it. */
  function pay(game, ai, action, counter) {
    const f = game.factions[ai.owner], before = f.credits, res = action();
    if (res.ok) { ai.spent += before - f.credits; ai[counter]++; }
    return res;
  }

  /* Valid tile nearest the anchor, keeping a one-tile lane between buildings so units can get out.
     Phase 5 (performance): nothing is scanned when the building could not be bought or unlocked anyway, and only the
     window around the AI's own buildings (the only place construction is allowed) is searched. */
  function place(game, ai, type, anchor) {
    const def = R().buildings[type], mine = G().own(game, ai.owner), spots = [];
    if (!def || game.factions[ai.owner].credits < G().buildingCost(game, ai.owner, type)) return;
    if (def.requires && !mine.some((b) => b.type === def.requires && b.state === "done")) return;
    const reach = R().maxBuildDistance;
    const c0 = Math.max(0, Math.min(...mine.map((b) => b.c)) - reach), c1 = Math.min(SAW.map.SIZE - 1, Math.max(...mine.map((b) => b.c)) + reach);
    const r0 = Math.max(0, Math.min(...mine.map((b) => b.r)) - reach), r1 = Math.min(SAW.map.SIZE - 1, Math.max(...mine.map((b) => b.r)) + reach);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      if (mine.some((b) => Math.max(Math.abs(b.c - c), Math.abs(b.r - r)) < 2)) continue;
      if (G().validatePlacement(game, ai.owner, type, c, r).ok) spots.push({ c, r, d: Math.hypot(c - anchor.c, r - anchor.r) });
    }
    spots.sort((a, b) => a.d - b.d || a.r - b.r || a.c - b.c);
    if (spots.length) pay(game, ai, () => G().placeBuilding(game, ai.owner, type, spots[0].c, spots[0].r), "built");
  }

  /* Returns the first plan entry that is missing (destroyed buildings are therefore rebuilt). */
  function missing(mine, plan) {
    const have = {};
    for (const b of mine) have[b.type] = (have[b.type] || 0) + 1;
    return plan.find((type) => have[type]-- > 0 ? false : true);
  }

  function train(game, ai, L, next, army, foes) {
    const f = game.factions[ai.owner];
    // While saving for the next building, keep only a small guard.
    const reserve = next && army.length >= L.wave ? G().buildingCost(game, ai.owner, next) : 0;
    const vehicles = foes.filter((u) => u.type === "tank").length;
    const producers = G().own(game, ai.owner).filter((b) => b.state === "done" && R().queueProducers.includes(b.type))
      .sort((a, b) => (a.type === "factory" ? 0 : 1) - (b.type === "factory" ? 0 : 1)); // tanks get first call on funds
    for (const p of producers) {
      if (f.queue.filter((q) => q.producer === p.id).length >= L.queue) continue;
      let item = "tank";
      if (p.type === "barracks") {
        if (L.counter) item = vehicles * 2 > foes.length - vehicles ? "lancer" : (ai.trained % 3 === 2 ? "lancer" : "rifleman");
        else item = ai.trained % 3 === 2 ? "lancer" : "rifleman";
      }
      if (f.credits - G().itemCost(game, ai.owner, item) < reserve) continue;
      pay(game, ai, () => G().enqueue(game, ai.owner, p.id, item), "trained");
    }
  }

  function attack(game, ai, units, kind, target) {
    const ids = units.filter((u) => !(u.order && u.order.kind === "attack" && u.order.target.id === target.id)).map((u) => u.id);
    if (ids.length) C().orderAttack(game, ai.owner, ids, kind, target.id);
  }

  /* Defend first, then send waves. */
  function command(game, ai, L, army, foes) {
    const mine = G().own(game, ai.owner), theirs = game.buildings.filter((b) => b.owner !== ai.owner);
    const threats = foes.filter((u) => mine.some((b) => dist(u, b) <= 7));
    if (threats.length && army.length) {
      ai.stance = "DEFENDING";
      for (const u of army) attack(game, ai, [u], "unit", nearest(u, threats));
      return;
    }
    ai.wave = ai.wave.filter((id) => C().unitById(game, id));
    if (!ai.wave.length && game.time >= L.firstAttack && army.length >= L.wave) ai.wave = army.map((u) => u.id);
    const wave = army.filter((u) => ai.wave.includes(u.id));
    if (!wave.length || !theirs.length) { ai.stance = missing(mine, L.plan) ? "BUILDING" : "MUSTERING"; return; }
    ai.stance = "ATTACKING";
    const rank = (b) => ["refinery", "factory", "barracks", "hq"].indexOf(b.type) + 1 || 9;
    for (const u of wave) {
      const close = L.focus && (nearest(u, foes.filter((e) => dist(u, e) <= 6)));
      if (close) { attack(game, ai, [u], "unit", close); continue; }
      const post = L.priority && nearest(u, theirs.filter((b) => b.type === "turret" && dist(u, b) <= 7));
      const goal = post || (L.priority ? theirs.slice().sort((a, b) => rank(a) - rank(b) || a.id - b.id)[0] : nearest(u, theirs));
      attack(game, ai, [u], "building", goal);
    }
  }

  function tick(game, ai, dt) {
    ai.timer -= dt;
    if (ai.timer > 0) return;
    const L = LEVELS[ai.level];
    ai.timer = L.think;
    const mine = G().own(game, ai.owner);
    if (!mine.length && !C().unitsOf(game, ai.owner).length) { ai.stance = "DEFEATED"; return; }
    const army = C().unitsOf(game, ai.owner), foes = game.units.filter((u) => u.owner !== ai.owner);
    const hq = mine.find((b) => b.type === "hq") || mine[0];
    const next = missing(mine, L.plan);
    if (hq && next) {
      const enemy = game.buildings.find((b) => b.owner !== ai.owner) || hq;
      // Guard Posts face the enemy; everything else clusters near the HQ.
      const anchor = next === "turret" ? { c: hq.c + Math.sign(enemy.c - hq.c) * 4, r: hq.r + Math.sign(enemy.r - hq.r) * 4 } : hq;
      place(game, ai, next, anchor);
    }
    train(game, ai, L, missing(G().own(game, ai.owner), L.plan), army, foes);
    for (const b of G().own(game, ai.owner)) if (!b.repairing && b.state === "done" && b.hp < b.maxHp) G().setRepair(game, ai.owner, b.id, true);
    command(game, ai, L, army, foes);
  }

  SAW.ai = { LEVELS, create, tick };
})(globalThis.SAW = globalThis.SAW || {});
