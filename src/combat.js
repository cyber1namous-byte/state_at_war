/* Phase 3: ground units, movement, combat, defensive structures, unit repair and battlefield feedback data.
   Pure logic with no DOM. The player UI and any future AI use the same order functions.
   Combat is deterministic: every attack is an instant hit with fixed damage (no randomness). */
(function (SAW) {
  "use strict";
  const R = () => SAW.RULES;
  const DIAG = Math.SQRT2;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  const size = () => SAW.map.SIZE;
  const idx = (c, r) => r * size() + c;
  const classOf = (t) => (t.kind === "unit" ? R().units[t.obj.type].class : "structure");

  /* ---------- lookups ---------- */
  const unitsOf = (game, owner) => game.units.filter((u) => u.owner === owner);
  const unitById = (game, id) => game.units.find((u) => u.id === id) || null;
  const buildingById = (game, id) => game.buildings.find((b) => b.id === id) || null;
  const position = (u) => (u.to ? { c: u.c + (u.to.c - u.c) * u.t, r: u.r + (u.to.r - u.r) * u.t } : { c: u.c, r: u.r });
  const tileOccupiedByUnit = (game, c, r, except) =>
    game.units.some((u) => u !== except && ((u.c === c && u.r === r) || (u.to && u.to.c === c && u.to.r === r)));
  const staticBlocked = (game, c, r) =>
    !SAW.map.inside(c, r) || SAW.game.terrainBlocked(game, c, r) || game.buildings.some((b) => b.c === c && b.r === r);
  const unitAt = (game, c, r) => game.units.find((u) => {
    const p = position(u); return Math.round(p.c) === c && Math.round(p.r) === r;
  }) || null;

  /* Distance in tiles from a point to a target; structures count from their edge. */
  function distanceTo(from, target) {
    const p = target.kind === "unit" ? position(target.obj) : { c: target.obj.c, r: target.obj.r };
    const d = Math.hypot(from.c - p.c, from.r - p.r);
    return target.kind === "building" ? Math.max(0, d - 0.5) : d;
  }
  const resolve = (game, kind, id) => {
    const obj = kind === "unit" ? unitById(game, id) : buildingById(game, id);
    return obj ? { kind, obj } : null;
  };

  /* ---------- effects, log ---------- */
  const effect = (game, e) => game.effects.push(Object.assign({ age: 0 }, e));
  function note(game, owner, text, name) {
    game.log.push({ time: game.time, owner, text, name });
    while (game.log.length > R().logLimit) game.log.shift();
  }

  /* ---------- spawning ---------- */
  function spawnUnit(game, owner, type, c, r) {
    const def = R().units[type], f = game.factions[owner];
    if (!f) return { ok: false, reason: "unknown-faction" };
    if (!def) return { ok: false, reason: "unknown-type" };
    if (!Number.isInteger(c) || !Number.isInteger(r) || !SAW.map.inside(c, r)) return { ok: false, reason: "out-of-bounds" };
    if (staticBlocked(game, c, r) || tileOccupiedByUnit(game, c, r)) return { ok: false, reason: "occupied" };
    const hp = Math.round(def.hp * SAW.game.mod(game, owner, "unitHp"));
    const u = { id: game.nextId++, owner, type, c, r, to: null, t: 0, hp, maxHp: hp, speed: def.speed * SAW.game.mod(game, owner, "unitSpeed"),
      order: null, path: [], cool: 0, repathIn: 0, waiting: 0, stuck: 0 };
    game.units.push(u);
    return { ok: true, unit: u };
  }

  /* Nearest free tile around a producer (rings of increasing size, then nearest first). */
  function spawnNear(game, owner, producer, type) {
    const max = R().spawnSearchRadius, cands = [];
    for (let dr = -max; dr <= max; dr++) for (let dc = -max; dc <= max; dc++) {
      const c = producer.c + dc, r = producer.r + dr;
      if (dc === 0 && dr === 0) continue;
      if (!SAW.map.inside(c, r) || staticBlocked(game, c, r) || tileOccupiedByUnit(game, c, r)) continue;
      cands.push({ c, r, d: Math.hypot(dc, dr) });
    }
    if (!cands.length) return { ok: false, reason: "no-space" };
    cands.sort((a, b) => a.d - b.d || a.r - b.r || a.c - b.c);
    return spawnUnit(game, owner, type, cands[0].c, cands[0].r);
  }

  /* ---------- pathfinding: Dijkstra over the 8-neighbour grid with no corner cutting ---------- */
  // Terrain never changes during a match, so its blocked-tile grid is built once per map (Phase 5, performance).
  const terrainGrids = new WeakMap();
  function terrainGrid(game) {
    let g = terrainGrids.get(game.data);
    if (!g) {
      g = new Uint8Array(size() * size());
      for (let r = 0; r < size(); r++) for (let c = 0; c < size(); c++) if (SAW.game.terrainBlocked(game, c, r)) g[idx(c, r)] = 1;
      terrainGrids.set(game.data, g);
    }
    return g;
  }
  function blockedGrid(game) {
    const g = terrainGrid(game).slice();
    for (const b of game.buildings) g[idx(b.c, b.r)] = 1;
    return g;
  }
  class Heap {
    constructor() { this.a = []; }
    push(cost, node) {
      const a = this.a; a.push([cost, node]);
      let i = a.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
    }
    pop() {
      const a = this.a, top = a[0], last = a.pop();
      if (a.length) {
        a[0] = last; let i = 0;
        for (;;) {
          const l = 2 * i + 1, r2 = l + 1; let m = i;
          if (l < a.length && a[l][0] < a[m][0]) m = l;
          if (r2 < a.length && a[r2][0] < a[m][0]) m = r2;
          if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m;
        }
      }
      return top;
    }
    get size() { return this.a.length; }
  }
  /* Returns { path, reached }. path excludes the start tile. When no goal tile is reachable, the path leads to
     the reachable tile closest to `closeTo` (so orders to unreachable places still make progress). */
  function search(grid, overlay, start, isGoal, closeTo, slack = 0) {
    const n = size() * size(), dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1);
    const heap = new Heap(), s = idx(start.c, start.r);
    // Phase 5 (performance): A* with a straight-line heuristic. `slack` is how far from `closeTo` a goal tile may be.
    const h = (c, r) => (closeTo ? Math.max(0, Math.hypot(c - closeTo.c, r - closeTo.r) - slack) : 0);
    dist[s] = 0; heap.push(h(start.c, start.r), s);
    let best = s, bestD = closeTo ? Math.hypot(start.c - closeTo.c, start.r - closeTo.r) : Infinity, goal = -1;
    const free = (c, r) => !grid[idx(c, r)] && !(overlay && overlay[idx(c, r)]);
    while (heap.size) {
      const [key, cur] = heap.pop();
      const c = cur % size(), r = (cur - c) / size();
      if (key > dist[cur] + h(c, r) + 1e-9) continue;
      if (cur !== s && isGoal(c, r)) { goal = cur; break; }
      if (closeTo) {
        const d = Math.hypot(c - closeTo.c, r - closeTo.r);
        if (d < bestD - 1e-9 || (Math.abs(d - bestD) < 1e-9 && dist[cur] < dist[best])) { bestD = d; best = cur; }
      }
      for (const [dc, dr] of DIRS) {
        const nc = c + dc, nr = r + dr;
        if (!SAW.map.inside(nc, nr) || !free(nc, nr)) continue;
        if (dc && dr && (grid[idx(c + dc, r)] || grid[idx(c, r + dr)])) continue; // no corner cutting
        const ni = idx(nc, nr), nd = dist[cur] + (dc && dr ? DIAG : 1);
        if (nd < dist[ni]) { dist[ni] = nd; prev[ni] = cur; heap.push(nd + h(nc, nr), ni); }
      }
    }
    const end = goal >= 0 ? goal : best;
    const path = [];
    for (let at = end; at !== s && at !== -1; at = prev[at]) path.push({ c: at % size(), r: (at - (at % size())) / size() });
    path.reverse();
    return { path, reached: goal >= 0 };
  }
  /* Plan for one unit. Other units block the plan first; if that cannot reach the goal, plan through them
     (they will have moved by the time the unit gets there, or the unit waits and re-plans). */
  function plan(game, u, isGoal, closeTo, slack = 0) {
    const grid = blockedGrid(game), overlay = new Uint8Array(size() * size());
    for (const o of game.units) if (o !== u) { overlay[idx(o.c, o.r)] = 1; if (o.to) overlay[idx(o.to.c, o.to.r)] = 1; }
    const start = { c: u.c, r: u.r };
    let res = search(grid, overlay, start, isGoal, closeTo, slack);
    if (!res.reached) { const loose = search(grid, null, start, isGoal, closeTo, slack); if (loose.reached) res = loose; }
    return res.path;
  }

  /* ---------- orders (player UI and AI share these) ---------- */
  function ownedUnits(game, owner, ids) {
    return (ids || []).map((id) => unitById(game, id)).filter((u) => u && u.owner === owner);
  }
  /* Distinct destination tiles around a click: nearest free walkable tiles, one per unit. */
  function formation(game, centre, units) {
    const mine = new Set(units);
    const spots = [];
    for (let dr = -8; dr <= 8; dr++) for (let dc = -8; dc <= 8; dc++) {
      const c = centre.c + dc, r = centre.r + dr;
      if (!SAW.map.inside(c, r) || staticBlocked(game, c, r)) continue;
      const other = game.units.find((o) => !mine.has(o) && ((o.c === c && o.r === r) || (o.to && o.to.c === c && o.to.r === r)));
      if (other) continue;
      spots.push({ c, r, d: Math.hypot(dc, dr) });
    }
    spots.sort((a, b) => a.d - b.d || a.r - b.r || a.c - b.c);
    const chosen = spots.slice(0, units.length);
    const pending = units.slice().sort((a, b) => Math.hypot(a.c - centre.c, a.r - centre.r) - Math.hypot(b.c - centre.c, b.r - centre.r) || a.id - b.id);
    return pending.map((u, i) => [u, chosen[i]]).filter((pair) => pair[1]);
  }
  function orderMove(game, owner, ids, c, r) {
    if (!game.factions[owner]) return { ok: false, reason: "unknown-faction" };
    const units = ownedUnits(game, owner, ids);
    if (!units.length) return { ok: false, reason: "no-units" };
    if (!Number.isInteger(c) || !Number.isInteger(r) || !SAW.map.inside(c, r)) return { ok: false, reason: "out-of-bounds" };
    const assigned = formation(game, { c, r }, units);
    if (!assigned.length) return { ok: false, reason: "blocked" };
    for (const [u, spot] of assigned) { u.order = { kind: "move", goal: { c: spot.c, r: spot.r } }; u.path = []; u.repathIn = 0; u.stuck = 0; u.waiting = 0; }
    return { ok: true, count: assigned.length };
  }
  function orderAttack(game, owner, ids, kind, targetId) {
    if (!game.factions[owner]) return { ok: false, reason: "unknown-faction" };
    const units = ownedUnits(game, owner, ids);
    if (!units.length) return { ok: false, reason: "no-units" };
    if (kind !== "unit" && kind !== "building") return { ok: false, reason: "bad-target" };
    const target = resolve(game, kind, targetId);
    if (!target) return { ok: false, reason: "bad-target" };
    if (target.obj.owner === owner) return { ok: false, reason: "not-enemy" };
    for (const u of units) { u.order = { kind: "attack", target: { kind, id: targetId }, auto: false }; u.path = []; u.repathIn = 0; u.stuck = 0; u.waiting = 0; }
    return { ok: true, count: units.length };
  }
  function orderStop(game, owner, ids) {
    const units = ownedUnits(game, owner, ids);
    if (!units.length) return { ok: false, reason: "no-units" };
    for (const u of units) { u.order = null; u.path = []; }
    return { ok: true, count: units.length };
  }

  /* ---------- combat ---------- */
  function damage(game, target, amount, attackerOwner) {
    const o = target.obj;
    o.hp -= amount;
    if (target.kind === "building" && o.state === "building") o.damageTaken = (o.damageTaken || 0) + amount;
    if (o.hp > 0) return;
    const at = target.kind === "unit" ? position(o) : { c: o.c, r: o.r };
    effect(game, { kind: "boom", c: at.c, r: at.r, ttl: R().effectLifetime.boom, big: target.kind === "building" });
    const name = target.kind === "unit" ? R().units[o.type].name : R().buildings[o.type].name;
    note(game, o.owner, `${name} destroyed (${o.owner}).`, name);
    // Phase 5: per-faction tallies for the end-of-match summary.
    const loser = game.factions[o.owner], winner = game.factions[attackerOwner];
    if (loser) loser.stats[target.kind === "unit" ? "unitsLost" : "buildingsLost"]++;
    if (winner) winner.stats[target.kind === "unit" ? "unitsKilled" : "buildingsKilled"]++;
    if (target.kind === "unit") game.units.splice(game.units.indexOf(o), 1);
    else {
      game.buildings.splice(game.buildings.indexOf(o), 1);
      // Orders waiting in a destroyed producer's queue are lost without refund.
      const f = game.factions[o.owner]; f.queue = f.queue.filter((q) => q.producer !== o.id);
    }
  }
  function shoot(game, attacker, attackerPos, attackerOwner, atk, target, dmgMult = 1) {
    const mult = atk.vs[classOf(target)] ?? 0;
    const tp = target.kind === "unit" ? position(target.obj) : { c: target.obj.c, r: target.obj.r };
    effect(game, { kind: "shot", from: { c: attackerPos.c, r: attackerPos.r }, to: tp, owner: attackerOwner, ttl: R().effectLifetime.shot });
    damage(game, target, atk.damage * mult * dmgMult, attackerOwner);
  }
  const enemyOf = (owner, o) => o.owner !== owner;

  /* Idle units pick the nearest enemy within range + sightBonus; enemy units are preferred over structures. */
  function acquire(game, u, def) {
    const from = position(u), sight = def.range + R().sightBonus;
    let best = null, bestScore = Infinity;
    for (const v of game.units) {
      if (!enemyOf(u.owner, v)) continue;
      const d = distanceTo(from, { kind: "unit", obj: v });
      if (d <= sight && d < bestScore) { best = { kind: "unit", id: v.id }; bestScore = d; }
    }
    for (const b of game.buildings) {
      if (!enemyOf(u.owner, b)) continue;
      const d = distanceTo(from, { kind: "building", obj: b }) + 3;
      if (d - 3 <= sight && d < bestScore) { best = { kind: "building", id: b.id }; bestScore = d; }
    }
    return best;
  }

  /* Phase 5 (performance): at most PLANS_PER_TICK path searches per simulation tick, so a big group ordered at once
     spreads its planning over a few ticks instead of causing one long frame. The order of units is fixed, so this is deterministic. */
  const PLANS_PER_TICK = 4;
  const takePlan = (game) => game.plansLeft-- > 0;

  /* ---------- per-unit update ---------- */
  function follow(game, u) {
    const n = u.path[0];
    if (!n) return;
    if (staticBlocked(game, n.c, n.r)) { u.path = []; u.repathIn = 0; return; }
    if (tileOccupiedByUnit(game, n.c, n.r, u)) { return "blocked"; }
    u.to = { c: n.c, r: n.r }; u.t = 0; u.path.shift(); u.waiting = 0; u.stuck = 0;
  }
  function advance(game, u, dt) {
    if (!u.to) return;
    const dist = (u.to.c !== u.c && u.to.r !== u.r) ? DIAG : 1;
    u.t += dt * (u.speed || R().units[u.type].speed) / dist;
    if (u.t >= 1) { u.c = u.to.c; u.r = u.to.r; u.to = null; u.t = 0; }
  }
  function stepUnit(game, u, dt) {
    const def = R().units[u.type];
    u.cool = Math.max(0, u.cool - dt); u.repathIn -= dt;
    advance(game, u, dt);
    if (u.to) return; // mid-step: cannot fire or re-plan until the tile is reached

    if (!u.order) {
      const found = acquire(game, u, def);
      if (!found) return;
      u.order = { kind: "attack", target: found, auto: true }; u.path = []; u.repathIn = 0;
    }
    const o = u.order;
    let blocked = false;
    if (o.kind === "move") {
      if (u.c === o.goal.c && u.r === o.goal.r) { u.order = null; u.path = []; return; }
      if (!u.path.length || u.repathIn <= 0) {
        if (!takePlan(game)) return; // Phase 5: path-planning budget per tick; the unit plans on the next tick
        u.path = plan(game, u, (c, r) => c === o.goal.c && r === o.goal.r, o.goal);
        u.repathIn = 1 + (u.id % 5) * 0.05;
        if (!u.path.length) { u.order = null; return; } // nothing closer is reachable
      }
      blocked = follow(game, u) === "blocked";
    } else {
      const target = resolve(game, o.target.kind, o.target.id);
      if (!target) { u.order = null; u.path = []; return; }
      const d = distanceTo(position(u), target);
      if (d <= def.range) {
        u.path = [];
        if (u.cool <= 0) { shoot(game, u, position(u), u.owner, def, target, SAW.game.mod(game, u.owner, "unitDamage")); u.cool = def.cooldown; }
        return;
      }
      if (!u.path.length || u.repathIn <= 0) {
        if (!takePlan(game)) return;
        const tp = target.kind === "unit" ? position(target.obj) : { c: target.obj.c, r: target.obj.r };
        u.path = plan(game, u, (c, r) => distanceTo({ c, r }, target) <= def.range - 0.25, { c: Math.round(tp.c), r: Math.round(tp.r) }, def.range + 1.25);
        u.repathIn = 0.8 + (u.id % 5) * 0.05;
        if (!u.path.length) { u.order = null; return; }
      }
      blocked = follow(game, u) === "blocked";
    }
    if (blocked) {
      u.waiting += dt;
      if (u.waiting > 0.6) {
        u.waiting = 0; u.path = []; u.repathIn = 0; u.stuck++;
        if (u.stuck > 5) { u.order = null; u.stuck = 0; }
      }
    }
  }

  /* Idle units standing near a finished own Repair Facility recover health for credits. */
  function repairUnits(game, dt) {
    const rep = R().unitRepair;
    for (const u of game.units) {
      if (u.hp >= u.maxHp || u.order || u.to) continue;
      const f = game.factions[u.owner];
      const near = game.buildings.some((b) => b.owner === u.owner && b.type === "repair" && b.state === "done" &&
        Math.hypot(b.c - u.c, b.r - u.r) <= rep.radius);
      if (!near) continue;
      const amount = Math.min(u.maxHp - u.hp, rep.ratePerSecond * dt, f.credits / rep.costPerHp);
      u.hp += amount; f.credits -= amount * rep.costPerHp;
      if (u.hp >= u.maxHp - 1e-9) u.hp = u.maxHp;
    }
  }
  /* Stationary defences fire at the nearest enemy unit in range. They never fire while under construction. */
  function defences(game, dt) {
    for (const b of game.buildings.slice()) {
      const atk = R().buildings[b.type].attack;
      if (!atk || b.state !== "done") continue;
      b.cool = Math.max(0, (b.cool || 0) - dt);
      if (b.cool > 0) continue;
      let best = null, bestD = Infinity;
      for (const u of game.units) {
        if (!enemyOf(b.owner, u)) continue;
        const d = distanceTo({ c: b.c, r: b.r }, { kind: "unit", obj: u });
        if (d <= atk.range && d < bestD) { best = u; bestD = d; }
      }
      if (!best) continue;
      b.cool = atk.cooldown;
      shoot(game, b, { c: b.c, r: b.r }, b.owner, atk, { kind: "unit", obj: best });
    }
  }
  function tick(game, dt) {
    game.plansLeft = PLANS_PER_TICK;
    for (const u of game.units.slice()) if (game.units.includes(u)) stepUnit(game, u, dt);
    defences(game, dt);
    repairUnits(game, dt);
    for (const e of game.effects) e.age += dt;
    game.effects = game.effects.filter((e) => e.age < e.ttl);
  }

  SAW.combat = { spawnUnit, spawnNear, orderMove, orderAttack, orderStop, tick, position, unitAt, unitsOf, unitById, buildingById, distanceTo, classOf };
})(globalThis.SAW = globalThis.SAW || {});
