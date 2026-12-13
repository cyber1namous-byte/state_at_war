const test = require("node:test");
const assert = require("node:assert");
for (const f of ["map", "rules", "game", "combat", "ai"]) require(`../src/${f}.js`);
const { map, RULES, game: G, combat: C, ai: AI } = globalThis.SAW;
const fresh = () => G.createGame(map.createMap(), ["player", "hostile"], { hostile: { c: 24, r: 6 } });
function play(level, seconds) {
  const g = fresh(), ai = AI.create(g, "hostile", level), seen = { attacked: null, min: Infinity };
  for (let t = 0; t < seconds; t += 0.05) {
    AI.tick(g, ai, 0.05); G.tick(g, 0.05);
    seen.min = Math.min(seen.min, g.factions.hostile.credits);
    if (ai.stance === "ATTACKING" && seen.attacked === null) seen.attacked = g.time;
  }
  return { g, ai, seen };
}
for (const level of Object.keys(AI.LEVELS)) test(`${level}: builds, trains, attacks, pays for everything`, () => {
  const { g, ai, seen } = play(level, 420);
  assert.ok(ai.built >= 3, "built"); assert.ok(ai.trained >= 6, "trained");
  assert.ok(seen.attacked >= AI.LEVELS[level].firstAttack, "attacked after its opening delay");
  assert.ok(seen.min >= 0);
  assert.ok(g.buildings.filter((b) => b.owner === "player").every((b) => b.hp < b.maxHp) || !g.buildings.some((b) => b.owner === "player"), "undefended player takes damage");
});
test("same starting credits and HQ as the player; first action is charged at list price", () => {
  const g = fresh(), ai = AI.create(g, "hostile", "hard");
  assert.strictEqual(g.factions.hostile.credits, g.factions.player.credits);
  assert.strictEqual(G.own(g, "hostile").length, 1);
  AI.tick(g, ai, 0.05);
  assert.strictEqual(ai.spent, RULES.buildings.refinery.cost);
  assert.strictEqual(g.factions.hostile.credits, RULES.startingCredits - ai.spent);
});
test("broke AI gets nothing", () => {
  const g = fresh(), ai = AI.create(g, "hostile", "hard");
  g.factions.hostile.credits = 0; AI.tick(g, ai, 0.05);
  assert.strictEqual(G.own(g, "hostile").length, 1); assert.strictEqual(g.units.length, 0); assert.strictEqual(ai.spent, 0);
});
test("defends its base against intruders", () => {
  const g = fresh(), ai = AI.create(g, "hostile");
  const d = C.spawnNear(g, "hostile", G.own(g, "hostile")[0], "tank").unit;
  const i = C.spawnNear(g, "player", G.own(g, "hostile")[0], "rifleman").unit;
  AI.tick(g, ai, 0.05);
  assert.strictEqual(ai.stance, "DEFENDING"); assert.strictEqual(d.order.target.id, i.id);
});
test("never touches the player's credits, queue or units", () => {
  const g = fresh(), ai = AI.create(g, "hostile", "hard");
  const u = C.spawnNear(g, "player", G.own(g, "player")[0], "rifleman").unit;
  AI.tick(g, ai, 0.05);
  assert.strictEqual(g.factions.player.credits, RULES.startingCredits); assert.strictEqual(g.factions.player.queue.length, 0); assert.strictEqual(u.order, null);
});
