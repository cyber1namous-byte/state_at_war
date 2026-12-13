/* Manual balance report (not part of `node --test`). Usage: node tests/balance.js [easy|normal|hard]
   Plays every faction against every other faction as AI vs AI duels, once from each start side, and prints
   win counts. Also plays an AI "player" at each difficulty against the baseline faction. Deterministic. */
for (const f of ["map", "rules", "game", "combat", "ai", "match"]) require(`../src/${f}.js`);
const { RULES, game: G, map, match: M, ai: AI, combat: C } = globalThis.SAW;
const level = process.argv[2] || "normal", LIMIT = 900;

function duel(typeA, typeB, lvlA, lvlB) {
  const types = { player: typeA, hostile: typeB };
  const g = G.createGame(map.createMap({ fords: true }), ["player", "hostile"], { player: M.STARTS[0], hostile: M.STARTS[1] }, { types });
  const a = AI.create(g, "player", lvlA), b = AI.create(g, "hostile", lvlB);
  for (let t = 0; t < LIMIT; t += 0.05) {
    AI.tick(g, a, 0.05); AI.tick(g, b, 0.05); G.tick(g, 0.05);
    for (const id of ["player", "hostile"]) if (!G.own(g, id).length) return { winner: id === "player" ? "hostile" : "player", time: g.time, lead: id === "player" ? -1 : 1 };
  }
  // Unresolved: the side with more surviving structure and unit health leads. lead is in [-1, 1] from the player slot's view.
  const value = (id) => G.own(g, id).reduce((s, x) => s + x.hp, 0) + C.unitsOf(g, id).reduce((s, x) => s + x.hp, 0);
  const va = value("player"), vb = value("hostile");
  return { winner: null, time: LIMIT, lead: (va - vb) / Math.max(1, va + vb) };
}

const order = RULES.factionOrder, tally = Object.fromEntries(order.map((k) => [k, { win: 0, loss: 0, lead: 0, behind: 0, even: 0, score: 0 }]));
console.log(`Faction duels, both AIs ${level}, limit ${LIMIT}s. "lead" = share of remaining structure+unit health (+x means ahead).`);
for (let i = 0; i < order.length; i++) for (let j = i + 1; j < order.length; j++) {
  const row = [];
  for (const [x, y] of [[order[i], order[j]], [order[j], order[i]]]) {
    const r = duel(x, y, level, level), leadForI = (x === order[i] ? 1 : -1) * r.lead;
    const w = leadForI > 0.1 ? order[i] : leadForI < -0.1 ? order[j] : null;
    if (r.winner) { tally[r.winner === "player" ? x : y].win++; tally[r.winner === "player" ? y : x].loss++; }
    else if (w) { tally[w].lead++; tally[w === order[i] ? order[j] : order[i]].behind++; } else { tally[order[i]].even++; tally[order[j]].even++; }
    tally[order[i]].score += leadForI; tally[order[j]].score -= leadForI;
    row.push(r.winner ? `${r.winner === "player" ? x : y} wins @${Math.round(r.time)}s` : `lead ${leadForI >= 0 ? order[i] : order[j]} ${Math.abs(leadForI).toFixed(2)}`);
  }
  console.log(`${order[i]} vs ${order[j]}: ${row.join(" | ")}`);
}
console.log("\nTotals over 6 games each (ahead = won outright or led by more than 0.10):");
for (const k of order) { const t = tally[k]; console.log(`${k.padEnd(9)} ahead ${t.win + t.lead}  behind ${t.loss + t.behind}  even ${t.even}  net score ${t.score.toFixed(2)}`); }

console.log("\nDifficulty ladder: an AI playing the player's slot (baseline faction, Normal) versus each AI level");
for (const lv of ["easy", "normal", "hard"]) {
  const r = duel("aurelian", "aurelian", "normal", lv);
  console.log(`normal vs ${lv}: ${r.winner ? (r.winner === "player" ? "normal wins" : lv + " wins") + " @" + Math.round(r.time) + "s" : "unresolved at " + LIMIT + "s"}`);
}
