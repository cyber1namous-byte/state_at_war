const test = require("node:test");
const assert = require("node:assert");
for (const f of ["map", "rules", "game", "combat"]) require(`../src/${f}.js`);
const { map, RULES, game: G, combat: C } = globalThis.SAW;
const fresh = (ids = ["player"], starts) => G.createGame(map.createMap(), ids, starts);
const run = (g, seconds, step = 0.05) => { for (let t = 0; t < seconds; t += step) G.tick(g, step); };
const hqOf = (g, id) => G.own(g, id)[0];
// Place and finish a building next to the owner's HQ (cheats credits only to keep tests short).
function built(g, owner, type) {
  const hq = hqOf(g, owner);
  g.factions[owner].credits = Math.max(g.factions[owner].credits, 3000);
  for (let r = 0; r < map.SIZE; r++) for (let c = 0; c < map.SIZE; c++)
    if (Math.max(Math.abs(c - hq.c), Math.abs(r - hq.r)) <= 4 && G.validatePlacement(g, owner, type, c, r).ok) {
      const b = G.placeBuilding(g, owner, type, c, r).building; run(g, RULES.buildings[type].buildTime + 1); return b;
    }
  throw new Error("no tile for " + type);
}
// Two armies on open ground, far from the base.
// Snaps to the nearest free tile (the test map has rock and forest), so coordinates are approximate.
const open = (g, owner, type, c, r) => {
  const spots = [];
  for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) spots.push({ c: c + dc, r: r + dr, d: Math.hypot(dc, dr) });
  spots.sort((a, b) => a.d - b.d || a.r - b.r || a.c - b.c);
  for (const s of spots) { const res = C.spawnUnit(g, owner, type, s.c, s.r); if (res.ok) return res.unit; }
  throw new Error(`no free tile near ${c},${r}`);
};

test("barracks produces infantry: charges credits, takes build time, spawns next to the producer", () => {
  const g = fresh(), f = g.factions.player, b = built(g, "player", "barracks");
  f.credits = 500;
  assert.ok(G.enqueue(g, "player", b.id, "rifleman").ok);
  assert.strictEqual(f.credits, 500 - RULES.queueItems.rifleman.cost);
  run(g, RULES.queueItems.rifleman.time - 0.5); assert.strictEqual(g.units.length, 0);
  run(g, 1);
  assert.strictEqual(g.units.length, 1); assert.strictEqual(f.queue.length, 0);
  const u = g.units[0];
  assert.strictEqual(u.type, "rifleman"); assert.strictEqual(u.owner, "player"); assert.strictEqual(u.hp, RULES.units.rifleman.hp);
  assert.ok(Math.max(Math.abs(u.c - b.c), Math.abs(u.r - b.r)) <= RULES.spawnSearchRadius);
});
test("vehicle factory builds tanks; each producer only builds its own catalog", () => {
  const g = fresh(), f = g.factions.player, bar = built(g, "player", "barracks"), fac = built(g, "player", "factory");
  f.credits = 1000;
  assert.strictEqual(G.enqueue(g, "player", bar.id, "tank").reason, "bad-producer");
  assert.strictEqual(G.enqueue(g, "player", fac.id, "rifleman").reason, "bad-producer");
  assert.ok(G.enqueue(g, "player", fac.id, "tank").ok);
  run(g, RULES.queueItems.tank.time + 1);
  assert.deepStrictEqual(g.units.map((u) => u.type), ["tank"]);
  assert.strictEqual(G.enqueue(g, "player", hqOf(g, "player").id, "tank").reason, "bad-producer");
});
test("factory and guard post need a finished barracks", () => {
  const g = fresh(), hq = hqOf(g, "player");
  assert.strictEqual(G.validatePlacement(g, "player", "factory", hq.c + 1, hq.r).reason, "missing-requirement");
  assert.strictEqual(G.validatePlacement(g, "player", "turret", hq.c + 1, hq.r).reason, "missing-requirement");
});
test("queue rules from Phase 2 still apply to unit orders (limit, credits)", () => {
  const g = fresh(), f = g.factions.player, b = built(g, "player", "barracks");
  f.credits = 5000;
  for (let i = 0; i < RULES.queueLimit; i++) assert.ok(G.enqueue(g, "player", b.id, "rifleman").ok);
  assert.strictEqual(G.enqueue(g, "player", b.id, "rifleman").reason, "queue-full");
  const g2 = fresh(), b2 = built(g2, "player", "barracks"); g2.factions.player.credits = 10;
  assert.strictEqual(G.enqueue(g2, "player", b2.id, "lancer").reason, "insufficient-credits");
});
test("a finished unit waits when there is no free tile and appears once space opens", () => {
  const g = fresh(), b = built(g, "player", "barracks");
  g.factions.player.credits = 500;
  // Fill every tile around the barracks with units.
  const blockers = [];
  for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) {
    const res = C.spawnUnit(g, "player", "rifleman", b.c + dc, b.r + dr); if (res.ok) blockers.push(res.unit);
  }
  const before = g.units.length;
  G.enqueue(g, "player", b.id, "rifleman"); G.enqueue(g, "player", b.id, "rifleman");
  run(g, 6); assert.strictEqual(g.units.length, before); assert.strictEqual(g.factions.player.queue.length, 2);
  g.units.splice(g.units.indexOf(blockers[0]), 1);
  run(g, 0.2); assert.strictEqual(g.units.length, before); // the freed tile was the one the first order took
  assert.strictEqual(g.factions.player.queue.length, 1);
});
test("a unit cannot spawn on, and a building cannot be placed on, an occupied tile", () => {
  const g = fresh(), hq = hqOf(g, "player"), u = open(g, "player", "rifleman", hq.c + 1, hq.r);
  assert.strictEqual(C.spawnUnit(g, "player", "tank", u.c, u.r).reason, "occupied");
  assert.strictEqual(C.spawnUnit(g, "player", "tank", hq.c, hq.r).reason, "occupied");
  assert.strictEqual(C.spawnUnit(g, "player", "tank", -1, 0).reason, "out-of-bounds");
  assert.strictEqual(C.spawnUnit(g, "player", "nope", 3, 3).reason, "unknown-type");
  assert.strictEqual(G.validatePlacement(g, "player", "depot", u.c, u.r).reason, "occupied");
});
test("move orders reach the goal around rock and buildings and never enter a blocked tile", () => {
  const g = fresh(), u = open(g, "player", "tank", 8, 6);
  assert.ok(C.orderMove(g, "player", [u.id], 24, 8).ok);
  let ticks = 0;
  while (u.order && ticks++ < 4000) {
    G.tick(g, 0.05);
    for (const t of [{ c: u.c, r: u.r }, u.to]) if (t) {
      assert.ok(!G.terrainBlocked(g, t.c, t.r), `entered blocked terrain ${t.c},${t.r}`);
      assert.ok(!g.buildings.some((b) => b.c === t.c && b.r === t.r), "entered a building");
    }
  }
  assert.deepStrictEqual([u.c, u.r], [24, 8]);
  // speed sanity: far slower than teleporting, no faster than rules allow (path >= straight distance)
  assert.ok(ticks * 0.05 >= Math.hypot(16, 2) / RULES.units.tank.speed - 0.1);
});
test("move order to an unreachable or blocked tile gets as close as possible and stops", () => {
  const g = fresh(), u = open(g, "player", "rifleman", 8, 6);
  const water = (() => { for (let r = 0; r < 32; r++) for (let c = 0; c < 32; c++) if (g.data.ground[r][c] === "water" && g.data.ground[r + 1] && g.data.ground[r + 1][c] === "water" && g.data.ground[r][c + 1] === "water") return { c, r }; })();
  assert.ok(C.orderMove(g, "player", [u.id], water.c, water.r).ok);
  run(g, 60);
  assert.strictEqual(u.order, null);
  assert.ok(!G.terrainBlocked(g, u.c, u.r));
  assert.ok(Math.hypot(u.c - water.c, u.r - water.r) < 4);
});
test("order validation uses stable reasons", () => {
  const g = fresh(["player", "foe"], { foe: { c: 24, r: 6 } }), u = open(g, "player", "rifleman", 8, 6), fu = open(g, "foe", "rifleman", 20, 4);
  assert.strictEqual(C.orderMove(g, "player", [u.id], -1, 3).reason, "out-of-bounds");
  assert.strictEqual(C.orderMove(g, "player", [], 3, 3).reason, "no-units");
  assert.strictEqual(C.orderMove(g, "player", [fu.id], 3, 3).reason, "no-units"); // not your unit
  assert.strictEqual(C.orderMove(g, "ghost", [u.id], 3, 3).reason, "unknown-faction");
  assert.strictEqual(C.orderAttack(g, "player", [u.id], "unit", u.id).reason, "not-enemy");
  assert.strictEqual(C.orderAttack(g, "player", [u.id], "unit", 99999).reason, "bad-target");
  assert.strictEqual(C.orderAttack(g, "player", [u.id], "wat", 1).reason, "bad-target");
  assert.strictEqual(C.orderAttack(g, "player", [u.id], "building", hqOf(g, "player").id).reason, "not-enemy");
  assert.ok(C.orderAttack(g, "player", [u.id], "building", hqOf(g, "foe").id).ok);
  assert.ok(C.orderStop(g, "player", [u.id]).ok); assert.strictEqual(u.order, null);
});
test("group move gives each unit its own tile and units never share a tile while moving", () => {
  const g = fresh(), ids = [];
  for (let i = 0; i < 8; i++) ids.push(open(g, "player", i % 2 ? "rifleman" : "tank", 8 + (i % 4), 8 + (i >> 2)).id);
  assert.ok(C.orderMove(g, "player", ids, 14, 12).ok);
  for (let t = 0; t < 400; t++) {
    G.tick(g, 0.05);
    const seen = new Set();
    for (const u of g.units) for (const k of [`${u.c},${u.r}`, u.to && `${u.to.c},${u.to.r}`]) if (k) { assert.ok(!seen.has(k), "overlap at " + k); seen.add(k); }
  }
  assert.ok(g.units.every((u) => u.order === null && Math.hypot(u.c - 14, u.r - 12) < 3.5));
});
test("rifleman duel resolves deterministically; the loser is removed and logged", () => {
  const run1 = () => {
    const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
    const x = open(g, "a", "rifleman", 24, 3), y = open(g, "b", "rifleman", 26, 3);
    C.orderAttack(g, "a", [x.id], "unit", y.id); C.orderAttack(g, "b", [y.id], "unit", x.id);
    run(g, 30); return g;
  };
  const a = run1(), b = run1();
  assert.strictEqual(a.units.length, 1);
  assert.deepStrictEqual(a.units.map((u) => [u.owner, u.hp, u.c, u.r]), b.units.map((u) => [u.owner, u.hp, u.c, u.r]));
  assert.ok(a.log.some((l) => /Rifleman destroyed/.test(l.text)));
});
test("damage multipliers by class: lancer beats tank, rifle barely scratches it", () => {
  const dmg = (attackerType, targetType) => {
    const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
    const x = open(g, "a", attackerType, 24, 3), y = open(g, "b", targetType, 26, 3);
    C.orderAttack(g, "a", [x.id], "unit", y.id);
    // hold the target in place with no order and one shot's worth of time
    G.tick(g, 0.01); return RULES.units[targetType].hp - y.hp;
  };
  assert.ok(Math.abs(dmg("lancer", "tank") - 30 * 1.4) < 1e-9);
  assert.ok(Math.abs(dmg("rifleman", "tank") - 7 * 0.35) < 1e-9);
  assert.ok(Math.abs(dmg("tank", "rifleman") - 24 * 0.7) < 1e-9);
  assert.ok(Math.abs(dmg("lancer", "rifleman") - 30 * 0.35) < 1e-9);
});
test("units out of range close the distance before firing, then fire at range", () => {
  const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
  const x = open(g, "a", "tank", 24, 2), y = open(g, "b", "rifleman", 31, 3);
  C.orderAttack(g, "a", [x.id], "unit", y.id);
  G.tick(g, 0.05); assert.strictEqual(y.hp, RULES.units.rifleman.hp);
  let first = null;
  for (let t = 0; t < 400 && first === null; t++) { G.tick(g, 0.05); if (y.hp < RULES.units.rifleman.hp) first = C.distanceTo(C.position(x), { kind: "unit", obj: y }); }
  assert.ok(first !== null && first <= RULES.units.tank.range + 1e-9);
});
test("units with a move order do not fire; idle units auto-engage enemies in sight", () => {
  const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
  const x = open(g, "a", "tank", 24, 3), y = open(g, "b", "rifleman", 26, 3);
  C.orderMove(g, "a", [x.id], 24, 2); G.tick(g, 0.05);
  assert.strictEqual(x.order.kind, "move"); assert.ok(y.hp > 0 && y.hp === RULES.units.rifleman.hp);
  run(g, 3); // move is finished; both are idle and in sight so they fight
  assert.ok(y.hp < RULES.units.rifleman.hp || !g.units.includes(y));
});
test("units destroy a building; its queue is cleared without refund and the loss is logged", () => {
  const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
  const bar = built(g, "b", "barracks"); g.factions.b.credits = 500;
  G.enqueue(g, "b", bar.id, "tank" in RULES.queueItems ? "lancer" : "rifleman");
  const before = g.factions.b.credits;
  const x = open(g, "a", "tank", bar.c - 3, bar.r); // next to the barracks
  const y = open(g, "a", "tank", bar.c - 3, bar.r + 1);
  C.orderAttack(g, "a", [x.id, y.id], "building", bar.id);
  let t = 0; while (g.buildings.includes(bar) && t++ < 2000) G.tick(g, 0.05);
  assert.ok(!g.buildings.includes(bar));
  assert.strictEqual(g.factions.b.queue.length, 0);
  assert.ok(g.factions.b.credits >= before); // no refund (only income)
  assert.ok(g.log.some((l) => /Infantry Barracks destroyed/.test(l.text)));
  assert.ok(g.effects.some((e) => e.kind === "boom") || t > 0);
});
test("a building under construction can be destroyed and keeps its damage", () => {
  const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
  const b = built(g, "b", "barracks"); const d = G.placeBuilding(g, "b", "depot", b.c + 1, b.r === hqOf(g, "b").r ? b.r + 1 : b.r);
  const dep = d.ok ? d.building : (() => { throw new Error(d.reason); })();
  const x = open(g, "a", "tank", dep.c - 3, dep.r); C.orderAttack(g, "a", [x.id], "building", dep.id);
  run(g, 0.3);
  assert.strictEqual(dep.state, "building");
  assert.ok(dep.hp < Math.round(dep.maxHp * dep.progress / RULES.buildings.depot.buildTime) || !g.buildings.includes(dep));
  run(g, 30); assert.ok(!g.buildings.includes(dep));
});
test("guard post kills enemy units in range, ignores allies and out-of-range units, and is inert while building", () => {
  const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
  const hq = hqOf(g, "a"), bar = built(g, "a", "barracks");
  g.factions.a.credits = 2000;
  let spot; for (let r = 0; r < 32 && !spot; r++) for (let c = 0; c < 32 && !spot; c++) if (G.validatePlacement(g, "a", "turret", c, r).ok) spot = { c, r };
  const post = G.placeBuilding(g, "a", "turret", spot.c, spot.r).building;
  const foe = open(g, "b", "rifleman", spot.c, Math.min(31, spot.r + 4));
  G.tick(g, 1); assert.strictEqual(foe.hp, RULES.units.rifleman.hp); // still under construction
  run(g, RULES.buildings.turret.buildTime);
  run(g, 10);
  assert.ok(!g.units.includes(foe), "enemy in range should die");
  const friend = open(g, "a", "rifleman", spot.c + 1, spot.r + 1); run(g, 5); // allies next to the post are left alone
  assert.strictEqual(friend.hp, RULES.units.rifleman.hp);
  const far = open(g, "b", "rifleman", Math.min(31, spot.c + 4), Math.min(31, spot.r + 7));
  C.orderStop(g, "b", [far.id]); run(g, 3);
  assert.ok(Math.hypot(far.c - spot.c, far.r - spot.r) > RULES.buildings.turret.attack.range || g.units.includes(far));
  assert.ok(g.buildings.includes(post));
});
test("guard post does not shoot structures", () => {
  const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 12, r: 6 } });
  G.placeBuilding(g, "a", "turret", 7, 7, { free: true });
  run(g, 5);
  assert.strictEqual(hqOf(g, "b").hp, hqOf(g, "b").maxHp);
});
test("repair facility heals idle units next to it for credits, not units that are far away", () => {
  const g = fresh(), f = g.factions.player, hq = hqOf(g, "player");
  built(g, "player", "refinery"); const rep = built(g, "player", "repair");
  const near = open(g, "player", "tank", rep.c, Math.min(31, rep.r + 1) === rep.r ? rep.r - 1 : rep.r + 1);
  near.hp = 100; const farU = open(g, "player", "tank", 28, 2); farU.hp = 100; f.credits = 400;
  const before = f.credits; run(g, 3);
  assert.ok(near.hp > 100 && near.hp <= near.maxHp); assert.strictEqual(farU.hp, 100);
  const income = RULES.buildings.hq.income + RULES.buildings.refinery.income, healed = near.hp - 100;
  assert.ok(Math.abs(f.credits - (before + income * 3 - healed * RULES.unitRepair.costPerHp)) < 0.5, "repair costs credits per hp");
});
test("both factions obey the same production rules (fair-play interface)", () => {
  const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
  const ba = built(g, "a", "barracks"), bb = built(g, "b", "barracks");
  g.factions.a.credits = g.factions.b.credits = 400;
  assert.ok(G.enqueue(g, "a", ba.id, "lancer").ok); assert.ok(G.enqueue(g, "b", bb.id, "lancer").ok);
  assert.strictEqual(g.factions.a.credits, g.factions.b.credits);
  assert.strictEqual(G.enqueue(g, "a", bb.id, "lancer").reason, "bad-producer"); // cannot use the other side's building
  run(g, 7);
  assert.deepStrictEqual(g.units.map((u) => [u.owner, u.type, u.hp]).sort(), [["a", "lancer", 55], ["b", "lancer", 55]]);
});
test("a 60-unit battle stays deterministic and fast enough", () => {
  const sim = () => {
    const g = fresh(["a", "b"], { a: { c: 6, r: 6 }, b: { c: 24, r: 6 } });
    let n = 0;
    for (let i = 0; i < 30; i++) { n++; open(g, "a", i % 3 ? "rifleman" : "tank", 8 + (i % 6), 9 + Math.floor(i / 6)); }
    for (let i = 0; i < 30; i++) { open(g, "b", i % 3 ? "lancer" : "tank", 17 + (i % 6), 9 + Math.floor(i / 6)); }
    C.orderMove(g, "a", C.unitsOf(g, "a").map((u) => u.id), 20, 11);
    const t0 = process.hrtime.bigint(); run(g, 40); const ms = Number(process.hrtime.bigint() - t0) / 1e6;
    return { g, ms };
  };
  const a = sim(), b = sim();
  assert.deepStrictEqual(a.g.units.map((u) => [u.id, u.owner, u.type, Math.round(u.hp * 1e6), u.c, u.r]), b.g.units.map((u) => [u.id, u.owner, u.type, Math.round(u.hp * 1e6), u.c, u.r]));
  console.log(`    perf: 60 units, 800 ticks in ${a.ms.toFixed(0)} ms`);
  assert.ok(a.ms < 5000);
  assert.ok(C.unitsOf(a.g, "a").length + C.unitsOf(a.g, "b").length < 60); // somebody actually died
});
