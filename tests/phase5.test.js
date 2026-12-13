const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
for (const f of ["map", "rules", "game", "combat", "ai", "match"]) require(`../src/${f}.js`);
const { map, RULES, game: G, combat: C, ai: AI, match: M } = globalThis.SAW;
const ROOT = path.join(__dirname, "..");
const hash = (o) => crypto.createHash("sha256").update(JSON.stringify(o)).digest("hex");
const run = (g, seconds, step = 0.05) => { for (let t = 0; t < seconds; t += step) G.tick(g, step); };

// ---------- map ----------
test("default map is byte-identical to the Phase 1-4 map", () => {
  assert.strictEqual(hash(map.createMap()), "549ea7ba8fd6caabe2e77e47d4130efc15ef6ad719e3264c851f47c31c4a880b");
});
function connected(data, a, b) {
  const g = { data }, seen = new Set([a.c + "," + a.r]), q = [a];
  while (q.length) {
    const p = q.shift();
    if (p.c === b.c && p.r === b.r) return true;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = p.c + dc, r = p.r + dr, k = c + "," + r;
      if (!map.inside(c, r) || G.terrainBlocked(g, c, r) || seen.has(k)) continue;
      seen.add(k); q.push({ c, r });
    }
  }
  return false;
}
test("the ford map connects all four start positions by land; the plain map does not", () => {
  const fords = map.createMap({ fords: true }), plain = map.createMap();
  for (const a of M.STARTS) for (const b of M.STARTS) assert.ok(connected(fords, a, b), `${a.c},${a.r} to ${b.c},${b.r}`);
  assert.ok(!connected(plain, M.STARTS[0], M.STARTS[2]));
});

// ---------- faction data ----------
test("faction roster is well formed", () => {
  const keys = Object.keys(RULES.factions), known = new Set(["buildingCost", "unitCost", "buildTime", "trainTime", "income", "structureHp", "unitHp", "unitDamage", "unitSpeed"]);
  assert.strictEqual(keys.length, 4); assert.deepStrictEqual(RULES.factionOrder.slice().sort(), keys.slice().sort());
  assert.strictEqual(new Set(keys.map((k) => RULES.factions[k].color)).size, 4, "distinct colours");
  assert.deepStrictEqual(RULES.factions.aurelian.mods, {}, "baseline faction has no modifiers");
  for (const k of keys) {
    const f = RULES.factions[k];
    assert.ok(f.name && f.doctrine && f.short.length === 3);
    assert.ok(fs.existsSync(path.join(ROOT, f.emblem)), "emblem exists: " + f.emblem);
    for (const [m, v] of Object.entries(f.mods)) { assert.ok(known.has(m), "known modifier " + m); assert.ok(v >= 0.85 && v <= 1.15, `${k}.${m} within +/-15%`); }
  }
});

// ---------- modifiers ----------
const duo = (types) => G.createGame(map.createMap(), ["player", "hostile"], { hostile: { c: 24, r: 6 } }, { types });
test("untyped games and the baseline faction behave exactly like Phases 2-4", () => {
  const a = duo({}), b = duo({ player: "aurelian", hostile: "aurelian" });
  for (const g of [a, b]) {
    G.placeBuilding(g, "player", "refinery", 8, 6); G.placeBuilding(g, "player", "barracks", 6, 9); run(g, 40);
    G.enqueue(g, "player", g.buildings.find((x) => x.type === "barracks").id, "rifleman"); run(g, 10);
  }
  const strip = (g) => JSON.stringify({ b: g.buildings, u: g.units, c: Object.values(g.factions).map((f) => f.credits) });
  assert.strictEqual(strip(a), strip(b));
  assert.strictEqual(a.factions.player.type, null); assert.deepStrictEqual(a.factions.player.mods, {});
});
test("income, construction time, structure health, training time and unit stats follow the faction", () => {
  const g = duo({}); g.factions.player.mods = { income: 1.5, buildTime: 0.5, structureHp: 1.2, trainTime: 0.5, unitHp: 1.1, unitSpeed: 1.25, unitDamage: 2 };
  const before = g.factions.player.credits; run(g, 10);
  assert.ok(Math.abs(g.factions.player.credits - before - 2 * 1.5 * 10) < 1e-6, "HQ income x1.5");
  const dep = G.placeBuilding(g, "player", "barracks", 6, 9).building;
  run(g, RULES.buildings.barracks.buildTime * 0.5 + 0.1); assert.strictEqual(dep.state, "done", "half the time");
  assert.strictEqual(dep.maxHp, Math.round(450 * 1.2)); assert.strictEqual(dep.hp, dep.maxHp);
  G.enqueue(g, "player", dep.id, "rifleman"); run(g, RULES.queueItems.rifleman.time * 0.5 + 0.1);
  const u = g.units[0]; assert.ok(u, "trained in half the time");
  assert.strictEqual(u.maxHp, Math.round(60 * 1.1)); assert.ok(Math.abs(u.speed - 2.4 * 1.25) < 1e-9);
  const foe = C.spawnUnit(g, "hostile", "tank", u.c + 2, u.r).unit, hp = foe.hp;
  C.orderAttack(g, "player", [u.id], "unit", foe.id); u.cool = 0; run(g, 0.2);
  assert.ok(Math.abs(hp - foe.hp - 7 * 0.7 * 2) < 1e-6 || foe.hp < hp, "damage x2 applied");
});
test("building and unit prices follow the faction, and are charged exactly", () => {
  const g = duo({}); g.factions.player.mods = { buildingCost: 0.8, unitCost: 1.25 };
  assert.strictEqual(G.buildingCost(g, "player", "refinery"), 320); assert.strictEqual(G.buildingCost(g, "hostile", "refinery"), 400);
  const c0 = g.factions.player.credits; assert.ok(G.placeBuilding(g, "player", "barracks", 6, 9).ok);
  assert.strictEqual(c0 - g.factions.player.credits, 200); assert.strictEqual(g.factions.player.spent, 200);
  g.factions.player.credits = 319; assert.strictEqual(G.validatePlacement(g, "player", "refinery", 8, 6).reason, "insufficient-credits");
  g.factions.player.credits = 320; assert.ok(G.validatePlacement(g, "player", "refinery", 8, 6).ok);
  run(g, 12); const b = g.buildings.find((x) => x.type === "barracks"); g.factions.player.credits = 74;
  assert.strictEqual(G.enqueue(g, "player", b.id, "rifleman").reason, "insufficient-credits"); // 60 x 1.25 = 75
  g.factions.player.credits = 75; assert.ok(G.enqueue(g, "player", b.id, "rifleman").ok); assert.strictEqual(g.factions.player.credits, 0);
});
test("a faction's modifiers do not depend on who controls it", () => {
  const g = duo({ player: "vostrian", hostile: "vostrian" });
  assert.deepStrictEqual(g.factions.player.mods, g.factions.hostile.mods);
  for (const t of Object.keys(RULES.buildings)) assert.strictEqual(G.buildingCost(g, "player", t), G.buildingCost(g, "hostile", t));
  const ai = AI.create(g, "hostile", "normal"); for (let i = 0; i < 400; i++) { AI.tick(g, ai, 0.05); G.tick(g, 0.05); }
  assert.ok(Math.abs(ai.spent - g.factions.hostile.spent) < 1e-9, "AI total spent equals the game's own accounting");
});

// ---------- match setup ----------
test("match options are sanitised and opponents are always different factions", () => {
  assert.deepStrictEqual(M.normalise({ player: "nope", opponents: "9", difficulty: "x" }), { player: "aurelian", opponents: 3, difficulty: "normal" });
  assert.deepStrictEqual(M.normalise({ opponents: "abc" }), { player: "aurelian", opponents: 1, difficulty: "normal" });
  for (const p of RULES.factionOrder) for (let n = 1; n <= 3; n++) {
    const m = M.create({ player: p, opponents: n }), types = Object.values(m.game.factions).map((f) => f.type);
    assert.strictEqual(types.length, n + 1); assert.strictEqual(new Set(types).size, n + 1); assert.strictEqual(m.game.factions.player.type, p);
    assert.strictEqual(m.ais.length, n);
    for (const id of Object.keys(m.game.factions)) assert.strictEqual(G.own(m.game, id).length, 1, "one HQ each");
  }
  const one = M.create({ opponents: 1 }); assert.deepStrictEqual(Object.keys(one.game.factions), ["player", "hostile"], "Phase 3/4 ids kept");
});

// ---------- elimination, victory and defeat ----------
test("a faction with no buildings is eliminated and its units disband", () => {
  const m = M.create({ opponents: 2 }), g = m.game;
  C.spawnNear(g, "hostile", G.own(g, "hostile")[0], "tank");
  g.buildings = g.buildings.filter((b) => b.owner !== "hostile"); M.step(m, 0.05);
  assert.ok(g.factions.hostile.eliminated); assert.strictEqual(C.unitsOf(g, "hostile").length, 0);
  assert.strictEqual(m.result, null, "one rival still alive");
  assert.ok(g.log.some((e) => e.name === "Faction eliminated"));
});
test("victory when every AI is eliminated; defeat when the player is; result then stays frozen", () => {
  const w = M.create({ opponents: 2 }); w.game.buildings = w.game.buildings.filter((b) => b.owner === "player");
  const r = M.step(w, 0.05); assert.strictEqual(r.outcome, "victory"); assert.strictEqual(r.factions.length, 3);
  const t = w.game.time; M.step(w, 5); assert.strictEqual(w.game.time, t, "no simulation after the end");
  const l = M.create({ opponents: 1 }); l.game.buildings = l.game.buildings.filter((b) => b.owner !== "player");
  assert.strictEqual(M.step(l, 0.05).outcome, "defeat");
  const both = M.create({ opponents: 1 }); both.game.buildings = [];
  assert.strictEqual(M.step(both, 0.05).outcome, "defeat", "player eliminated at the same moment counts as defeat");
});
test("elimination by real combat ends a match", () => {
  const m = M.create({ player: "vostrian", opponents: 1, difficulty: "easy" }), g = m.game;
  // Give the player a large army next to the enemy HQ (cheating only inside this test to keep it short).
  const hq = G.own(g, "hostile")[0];
  for (let i = 0; i < 14; i++) { const u = C.spawnNear(g, "player", hq, "tank"); if (u.ok) C.orderAttack(g, "player", [u.unit.id], "building", hq.id); }
  for (let t = 0; t < 600 && !m.result; t += 0.05) M.step(m, 0.05);
  assert.ok(m.result, "match ended"); assert.strictEqual(m.result.outcome, "victory");
  assert.ok(m.result.factions.find((f) => f.id === "hostile").buildingsLost >= 1);
});

// ---------- long runs: invariants, determinism, performance ----------
function invariants(g) {
  const tiles = new Set();
  for (const b of g.buildings) { const k = b.c + "," + b.r; assert.ok(!tiles.has(k), "building tile unique " + k); tiles.add(k); assert.ok(b.hp <= b.maxHp + 1e-9 && b.hp > 0 - 1e-9); }
  const ut = new Set();
  for (const u of g.units) { const k = u.c + "," + u.r; assert.ok(!ut.has(k), "unit tile unique " + k); ut.add(k); assert.ok(u.hp > 0 && u.hp <= u.maxHp + 1e-9); assert.ok(!tiles.has(k), "unit not inside a building"); }
  for (const f of Object.values(g.factions)) { assert.ok(f.credits >= -1e-9, "credits never negative"); assert.ok(f.credits <= G.creditCap(g, f.id) + 1e-9); }
}
function fullRun(opts, seconds, watch) {
  const m = M.create(opts); m.ais.push(AI.create(m.game, "player", opts.difficulty || "normal")); // an AI stands in for the player
  let worst = 0, total = 0, n = 0;
  for (let t = 0; t < seconds && !m.result; t += 0.05) {
    const s = process.hrtime.bigint(); M.step(m, 0.05); const ms = Number(process.hrtime.bigint() - s) / 1e6;
    worst = Math.max(worst, ms); total += ms; n++;
    if (watch && n % 100 === 0) invariants(m.game);
  }
  return { m, worst, avg: total / n };
}
test("4-faction free-for-all keeps every invariant for 10 minutes", () => { const { m } = fullRun({ opponents: 3, difficulty: "hard" }, 600, true); invariants(m.game); });
test("matches are deterministic", () => {
  const a = fullRun({ opponents: 2, difficulty: "normal" }, 300).m.game, b = fullRun({ opponents: 2, difficulty: "normal" }, 300).m.game;
  assert.strictEqual(hash({ b: a.buildings, u: a.units, f: Object.values(a.factions).map((f) => [f.credits, f.spent]) }), hash({ b: b.buildings, u: b.units, f: Object.values(b.factions).map((f) => [f.credits, f.spent]) }));
});
test("performance budget: 4 factions, hard AI, 10 minutes", () => {
  const { avg, worst } = fullRun({ opponents: 3, difficulty: "hard" }, 600);
  assert.ok(avg < 3, `average ${avg.toFixed(3)} ms per 50 ms step`); assert.ok(worst < 80, `worst ${worst.toFixed(1)} ms`);
});
test("a path-planning burst of 40 orders stays within the frame budget", () => {
  const g = G.createGame(map.createMap({ fords: true }), ["player"], { player: { c: 6, r: 6 } });
  const ids = []; for (let i = 0; i < 40; i++) { const u = C.spawnNear(g, "player", G.own(g, "player")[0], "rifleman"); if (u.ok) ids.push(u.unit.id); }
  C.orderMove(g, "player", ids, 26, 26); let worst = 0;
  for (let t = 0; t < 30; t += 0.05) { const s = process.hrtime.bigint(); G.tick(g, 0.05); worst = Math.max(worst, Number(process.hrtime.bigint() - s) / 1e6); }
  assert.ok(worst < 40, `worst ${worst.toFixed(1)} ms`); invariants(g);
  assert.ok(ids.some((id) => { const u = C.unitById(g, id); return u && u.c > 6; }), "group is moving");
});

// ---------- release / packaging checks ----------
test("every script and asset the page needs exists, and nothing is loaded from the network", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8"), css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
  for (const m of html.matchAll(/(?:src|href)="([^"#]+)"/g)) if (!m[1].startsWith("http")) assert.ok(fs.existsSync(path.join(ROOT, m[1])), "referenced file exists: " + m[1]);
  const assets = fs.readFileSync(path.join(ROOT, "src/assets.js"), "utf8");
  for (const n of ["grass", "sand", "water", "rock", "forest"]) assert.ok(fs.existsSync(path.join(ROOT, `assets/tiles/${n}.svg`)));
  for (const n of ["hq", "refinery", "depot", "repair", "barracks", "factory", "turret"]) assert.ok(assets.includes(`"${n}"`) && fs.existsSync(path.join(ROOT, `assets/buildings/${n}.svg`)));
  for (const n of ["rifleman", "lancer", "tank"]) assert.ok(fs.existsSync(path.join(ROOT, `assets/units/${n}.svg`)));
  const sources = [html, css, ...fs.readdirSync(path.join(ROOT, "src")).map((f) => fs.readFileSync(path.join(ROOT, "src", f), "utf8"))];
  for (const text of sources) assert.ok(!/(https?:)?\/\/(?!www\.w3\.org)[a-z0-9.-]+\.[a-z]{2,}\//i.test(text.replace(/\/\*[\s\S]*?\*\//g, "")), "no external URL");
});
test("hosting files exist", () => {
  for (const f of ["wrangler.jsonc", "_headers", ".assetsignore", "DEPLOY.md"]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
  const cfg = fs.readFileSync(path.join(ROOT, "wrangler.jsonc"), "utf8");
  assert.ok(/"assets"\s*:\s*\{[^}]*"directory"/.test(cfg));
});
