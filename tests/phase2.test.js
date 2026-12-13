const test = require("node:test");
const assert = require("node:assert");
require("../src/map.js"); require("../src/rules.js"); require("../src/game.js");
const { map, RULES, game: G } = globalThis.SAW;
const fresh = (ids) => G.createGame(map.createMap(), ids);
const freeTile = (g, near, type = "depot") => {
  for (let r = 0; r < map.SIZE; r++) for (let c = 0; c < map.SIZE; c++)
    if (Math.max(Math.abs(c - near.c), Math.abs(r - near.r)) <= 3 && G.validatePlacement(g, "player", type, c, r).ok) return { c, r };
  throw new Error("no free tile");
};

test("game starts with an HQ and starting credits", () => {
  const g = fresh(); const hq = g.buildings[0];
  assert.strictEqual(hq.type, "hq"); assert.strictEqual(hq.state, "done");
  assert.strictEqual(g.factions.player.credits, RULES.startingCredits);
});
test("valid placement deducts cost and starts construction", () => {
  const g = fresh(), t = freeTile(g, g.buildings[0]);
  const res = G.placeBuilding(g, "player", "depot", t.c, t.r);
  assert.ok(res.ok); assert.strictEqual(res.building.state, "building");
  assert.strictEqual(g.factions.player.credits, RULES.startingCredits - RULES.buildings.depot.cost);
});
test("construction completes after build time", () => {
  const g = fresh(), t = freeTile(g, g.buildings[0]);
  const b = G.placeBuilding(g, "player", "depot", t.c, t.r).building;
  G.tick(g, RULES.buildings.depot.buildTime / 2);
  assert.strictEqual(b.state, "building");
  G.tick(g, RULES.buildings.depot.buildTime);
  assert.strictEqual(b.state, "done"); assert.strictEqual(b.hp, b.maxHp);
});
test("invalid placements are rejected with stable reasons and cost nothing", () => {
  const g = fresh(), hq = g.buildings[0], before = g.factions.player.credits;
  const water = (() => { for (let r = 0; r < 32; r++) for (let c = 0; c < 32; c++) if (g.data.ground[r][c] === "water") return { c, r }; })();
  const rock = (() => { for (let r = 0; r < 32; r++) for (let c = 0; c < 32; c++) if (g.data.feature[r][c] === "rock") return { c, r }; })();
  const cases = [
    [["depot", hq.c, hq.r], "occupied"], [["depot", -1, 0], "out-of-bounds"], [["depot", 1.5, 2], "out-of-bounds"],
    [["depot", 40, 40], "out-of-bounds"], [["depot", water.c, water.r], "bad-terrain"], [["depot", rock.c, rock.r], "blocked-feature"],
    [["hq", 10, 10], "not-buildable"], [["nope", 10, 10], "unknown-type"], [["repair", hq.c + 1, hq.r], "missing-requirement"],
    [["depot", 31, 0], "too-far"]
  ];
  for (const [args, reason] of cases) {
    const res = G.placeBuilding(g, "player", ...args);
    assert.strictEqual(res.ok, false, reason); assert.strictEqual(res.reason, reason);
  }
  assert.strictEqual(g.factions.player.credits, before); assert.strictEqual(g.buildings.length, 1);
});
test("insufficient credits is rejected", () => {
  const g = fresh(), t = freeTile(g, g.buildings[0]);
  g.factions.player.credits = RULES.buildings.depot.cost - 1;
  assert.strictEqual(G.placeBuilding(g, "player", "depot", t.c, t.r).reason, "insufficient-credits");
});
test("same-tile double placement is rejected", () => {
  const g = fresh(), t = freeTile(g, g.buildings[0]);
  assert.ok(G.placeBuilding(g, "player", "depot", t.c, t.r).ok);
  assert.strictEqual(G.placeBuilding(g, "player", "depot", t.c, t.r).reason, "occupied");
});
test("income comes only from completed buildings and respects the cap", () => {
  const g = fresh(), f = g.factions.player;
  G.tick(g, 10); assert.strictEqual(Math.round(f.credits), RULES.startingCredits + 10 * RULES.buildings.hq.income);
  const t = freeTile(g, g.buildings[0]); const before = f.credits;
  G.placeBuilding(g, "player", "refinery", t.c, t.r);
  G.tick(g, 1); // refinery still under construction: only HQ income
  assert.ok(Math.abs(f.credits - (before - RULES.buildings.refinery.cost + RULES.buildings.hq.income)) < 1e-6);
  G.tick(g, 100000); assert.strictEqual(f.credits, G.creditCap(g, "player"));
});
test("depot raises the credit cap only when complete", () => {
  const g = fresh(), t = freeTile(g, g.buildings[0]);
  G.placeBuilding(g, "player", "depot", t.c, t.r);
  assert.strictEqual(G.creditCap(g, "player"), RULES.creditCap);
  G.tick(g, 10); assert.strictEqual(G.creditCap(g, "player"), RULES.creditCap + RULES.depotCapBonus);
});
test("production queue charges credits, runs in order and respects limits", () => {
  const g = fresh(), f = g.factions.player, hq = g.buildings[0];
  const t = freeTile(g, hq, "barracks"); const b = G.placeBuilding(g, "player", "barracks", t.c, t.r).building;
  assert.strictEqual(G.enqueue(g, "player", b.id, "drill").reason, "bad-producer"); // not complete
  G.tick(g, 20); f.credits = 1000;
  for (let i = 0; i < RULES.queueLimit; i++) assert.ok(G.enqueue(g, "player", b.id, "drill").ok);
  assert.strictEqual(G.enqueue(g, "player", b.id, "drill").reason, "queue-full");
  assert.strictEqual(f.credits, 1000 - RULES.queueLimit * RULES.queueItems.drill.cost);
  G.tick(g, RULES.queueItems.drill.time + 0.01);
  assert.strictEqual(f.queue.length, RULES.queueLimit - 1);
  assert.strictEqual(G.enqueue(g, "player", hq.id, "drill").reason, "bad-producer");
  f.credits = 0; assert.strictEqual(G.enqueue(g, "player", b.id, "drill").reason, "insufficient-credits");
});
test("repair needs a repair facility, costs credits and stops at full health", () => {
  const g = fresh(), f = g.factions.player, hq = g.buildings[0];
  hq.hp = hq.maxHp - 100;
  assert.strictEqual(G.setRepair(g, "player", hq.id, true).reason, "missing-requirement");
  const r1 = freeTile(g, hq, "refinery"); G.placeBuilding(g, "player", "refinery", r1.c, r1.r); G.tick(g, 20);
  const r2 = freeTile(g, hq, "repair"); G.placeBuilding(g, "player", "repair", r2.c, r2.r); G.tick(g, 20);
  f.credits = 500; hq.hp = hq.maxHp - 100;
  assert.ok(G.setRepair(g, "player", hq.id, true).ok);
  G.tick(g, 10);
  assert.strictEqual(hq.hp, hq.maxHp); assert.strictEqual(hq.repairing, false);
  assert.ok(Math.abs(f.credits - (500 - 100 * RULES.repairCostPerHp + 10 * (RULES.buildings.hq.income + RULES.buildings.refinery.income))) < 1);
  assert.strictEqual(G.setRepair(g, "player", hq.id, true).reason, "full-health");
});
test("two factions use identical rules and are isolated (AI-facing interface)", () => {
  const g = fresh(["player", "ai1"]);
  assert.strictEqual(g.factions.player.credits, g.factions.ai1.credits);
  const hq2 = G.own(g, "ai1")[0];
  let spot; for (let r = 0; r < 32 && !spot; r++) for (let c = 0; c < 32 && !spot; c++) if (G.validatePlacement(g, "ai1", "depot", c, r).ok) spot = { c, r };
  assert.ok(G.placeBuilding(g, "ai1", "depot", spot.c, spot.r).ok);
  assert.strictEqual(g.factions.ai1.credits, RULES.startingCredits - RULES.buildings.depot.cost);
  assert.strictEqual(g.factions.player.credits, RULES.startingCredits);
  assert.strictEqual(G.placeBuilding(g, "ghost", "depot", spot.c, spot.r).reason, "unknown-faction");
  // The same rejection applies to both owners: a tile far from the owner's buildings is "too-far".
  const far = { c: 31, r: 0 };
  assert.strictEqual(G.validatePlacement(g, "player", "depot", far.c, far.r).reason, "too-far");
  assert.strictEqual(G.validatePlacement(g, "ai1", "depot", far.c, far.r).reason, "too-far");
  // An AI building cannot satisfy the player's requirements or distance rule.
  assert.strictEqual(G.validatePlacement(g, "player", "depot", hq2.c + 1, hq2.r).reason, "too-far");
});
