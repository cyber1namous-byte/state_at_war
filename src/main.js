/* STATE AT WAR, Phase 3: bootstrap, render loop, HUD, construction UI, unit selection and orders. */
/* STATE AT WAR, Phase 5: bootstrap, render loop, HUD, construction UI, unit orders, match setup and result screens. */
(function (SAW) {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const canvas = $("viewport"), message = $("map-message"), shell = $("app-shell");
  const map = SAW.map, camera = SAW.createCamera(map);
  const G = SAW.game, C = SAW.combat, M = SAW.match, RULES = SAW.RULES, PLAYER = "player";
  const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Before a match starts the map is drawn empty behind the setup dialog.
  let match = null, game = G.createGame(map.createMap({ fords: true }), []);
  let paused = false, resultShown = false, eliminatedSeen = new Set();

  const state = { pointer: null, hover: null, selected: null, placing: null, units: [], box: null };
  const label = (t) => t ? `${String(t.c).padStart(2, "0")} : ${String(t.r).padStart(2, "0")}` : "-- : --";
  const title = (s) => s ? s[0].toUpperCase() + s.slice(1) : "None";
  const text = (id, value) => { if ($(id).textContent !== value) $(id).textContent = value; };
  const clock = (t) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  const REASONS = {
    "out-of-bounds": "That tile is outside the map.", "bad-terrain": "Buildings cannot be placed on water.",
    "blocked-feature": "Rock and forest block construction.", occupied: "That tile is already occupied.",
    "missing-requirement": "A required building is not finished yet.", "too-far": "Too far from your existing buildings.",
    "insufficient-credits": "Not enough credits.", "not-buildable": "That building cannot be built.",
    "queue-full": "The queue is full.", "bad-producer": "That building cannot build this.",
    "full-health": "Already at full health.", blocked: "No free tile there.", "no-units": "No units selected.",
    "not-enemy": "That is not an enemy.", "bad-target": "That target no longer exists."
  };
  const say = (msg, error) => { const el = $("build-msg"); el.textContent = msg; el.className = "build-msg" + (error ? " error" : ""); };
  const sayUnit = (msg, error) => { const el = $("unit-msg"); el.textContent = msg; el.className = "build-msg" + (error ? " error" : ""); };
  const announce = (msg) => { $("match-msg").textContent = msg; };
  const buildingAt = (t) => t && game.buildings.find((b) => b.c === t.c && b.r === t.r);
  const myUnits = () => C.unitsOf(game, PLAYER);
  const selectedUnits = () => state.units.map((id) => C.unitById(game, id)).filter(Boolean);
  const factionName = (id) => (game.factions[id] && game.factions[id].name) || id;

  // ----- dialogs: the rest of the page is inert while one is open, and focus returns afterwards -----
  let returnFocus = null;
  function openDialog(id, focusId) {
    returnFocus = document.activeElement;
    $(id).hidden = false; shell.inert = true;
    const target = $(focusId) || $(id).querySelector("button, input, select");
    if (target) target.focus();
  }
  function closeDialog(id) {
    $(id).hidden = true; shell.inert = !$("setup").hidden || !$("result").hidden;
    if (shell.inert === false) { const f = returnFocus && document.contains(returnFocus) ? returnFocus : canvas; f.focus({ preventScroll: true }); }
  }
  const pct = (m) => Math.round((m - 1) * 100);
  const MOD_TEXT = { buildingCost: "building cost", unitCost: "unit cost", buildTime: "construction time", trainTime: "training time", income: "income",
    structureHp: "structure health", unitHp: "unit health", unitDamage: "unit damage", unitSpeed: "unit speed" };
  const modLine = (mods) => {
    const parts = Object.entries(mods).map(([k, v]) => `${v > 1 ? "+" : "−"}${Math.abs(pct(v))}% ${MOD_TEXT[k]}`);
    return parts.length ? parts.join(" · ") : "No modifiers";
  };

  // ----- setup dialog (faction cards are generated from the rules data) -----
  const params = new URLSearchParams(location.search);
  const optionBox = $("faction-options");
  for (const key of RULES.factionOrder) {
    const f = RULES.factions[key], lab = document.createElement("label");
    lab.className = "faction-option";
    const input = document.createElement("input");
    input.type = "radio"; input.name = "faction"; input.value = key; input.checked = key === M.normalise({ player: params.get("faction") }).player;
    const img = document.createElement("img"); img.src = SAW.assetPath(f.emblem); img.alt = ""; img.width = 40; img.height = 40;
    const box = document.createElement("span"), name = document.createElement("strong"), doc = document.createElement("small"), mods = document.createElement("small");
    name.textContent = f.name; doc.textContent = f.doctrine; mods.textContent = modLine(f.mods); mods.className = "mods";
    box.append(name, doc, mods); lab.append(input, img, box); optionBox.appendChild(lab);
  }
  $("difficulty").value = M.normalise({ difficulty: params.get("difficulty") }).difficulty;
  $("opponents").value = String(M.normalise({ opponents: params.get("opponents") }).opponents);
  $("setup-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const picked = optionBox.querySelector("input:checked");
    startMatch({ player: picked && picked.value, opponents: $("opponents").value, difficulty: $("difficulty").value });
  });
  const openSetup = () => { paused = false; $("result").hidden = true; openDialog("setup", "btn-start"); };
  $("btn-new").addEventListener("click", openSetup);
  $("btn-again").addEventListener("click", () => { closeDialog("result"); openSetup(); });
  $("btn-review").addEventListener("click", () => { closeDialog("result"); canvas.focus({ preventScroll: true }); });
  function setPaused(on) {
    if (!match || match.result) return;
    paused = on; $("btn-pause").setAttribute("aria-pressed", String(on)); $("btn-pause").textContent = on ? "RESUME (P)" : "PAUSE (P)";
    message.hidden = !on; message.textContent = on ? "PAUSED. Press P or RESUME to continue." : "";
    announce(on ? "Paused." : "Resumed.");
  }
  $("btn-pause").addEventListener("click", () => { setPaused(!paused); canvas.focus({ preventScroll: true }); });

  // ----- screen picking (sprites stand above their tile, so units and enemy buildings are hit-tested on screen) -----
  const screenOf = (c, r) => { const p = map.toWorld(c, r); return camera.worldToScreen(p.x, p.y); };
  function pickUnit(p, filter) {
    const hits = game.units.filter(filter).map((u) => { const g = C.position(u), s = screenOf(g.c, g.r); return { u, s, d: g.c + g.r }; })
      .filter((h) => Math.abs(p.x - h.s.x) <= 13 && p.y >= h.s.y - 36 && p.y <= h.s.y + 8);
    hits.sort((a, b) => b.d - a.d);
    return hits.length ? hits[0].u : null;
  }
  function pickBuilding(p, tile, filter) {
    const hits = game.buildings.filter(filter).map((b) => ({ b, s: screenOf(b.c, b.r) }))
      .filter((h) => Math.abs(p.x - h.s.x) <= 26 && p.y >= h.s.y - 62 && p.y <= h.s.y + 16);
    hits.sort((a, b) => (b.b.c + b.b.r) - (a.b.c + a.b.r));
    if (hits.length) return hits[0].b;
    const t = tile && buildingAt(tile);
    return t && filter(t) ? t : null;
  }

  // ----- build menu (one button per buildable type, generated from the rules data; prices follow the player's faction) -----
  const menu = $("build-menu"); let buttons = {};
  function buildMenu() {
    menu.replaceChildren(); buttons = {};
    for (const [type, def] of Object.entries(RULES.buildings)) {
      if (!def.buildable) continue;
      const b = document.createElement("button");
      b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.innerHTML = `<span>${def.name}</span><small>${G.buildingCost(game, PLAYER, type)} cr</small>`;
      b.addEventListener("click", () => {
        state.placing = state.placing === type ? null : type;
        if (state.placing) state.units = [];
        say(state.placing ? `Placing ${def.name}. Click a tile. Escape cancels.` : "Placement cancelled.");
      });
      menu.appendChild(b); buttons[type] = b;
    }
  }

  // ----- unit orders -----
  function command(tile, info) {
    const ids = state.units;
    if (!ids.length || !tile) return;
    const p = info && info.screen;
    const foeUnit = p && pickUnit(p, (u) => u.owner !== PLAYER);
    const foeBuilding = !foeUnit && pickBuilding(p || screenOf(tile.c, tile.r), tile, (b) => b.owner !== PLAYER);
    let res, what;
    if (foeUnit) { res = C.orderAttack(game, PLAYER, ids, "unit", foeUnit.id); what = `Attacking ${RULES.units[foeUnit.type].name}.`; }
    else if (foeBuilding) { res = C.orderAttack(game, PLAYER, ids, "building", foeBuilding.id); what = `Attacking ${RULES.buildings[foeBuilding.type].name}.`; }
    else { res = C.orderMove(game, PLAYER, ids, tile.c, tile.r); what = "Moving."; }
    sayUnit(res.ok ? what : (REASONS[res.reason] || res.reason), !res.ok);
  }
  function selectUnits(list, add) {
    const ids = list.map((u) => u.id);
    state.units = add ? Array.from(new Set([...state.units, ...ids])) : ids;
    if (state.units.length) { state.selected = null; state.placing = null; }
  }
  function onTile(tile, info = {}) {
    if (state.placing && tile) {
      const type = state.placing, res = G.placeBuilding(game, PLAYER, type, tile.c, tile.r);
      if (res.ok) { say(`${RULES.buildings[type].name} construction started.`); state.placing = null; }
      else say(REASONS[res.reason] || res.reason, true);
      return;
    }
    const mine = info.screen && pickUnit(info.screen, (u) => u.owner === PLAYER);
    if (mine) {
      if (info.shift && state.units.includes(mine.id)) state.units = state.units.filter((id) => id !== mine.id);
      else selectUnits([mine], info.shift);
      return;
    }
    const own = tile && buildingAt(tile);
    if (state.units.length && !(own && own.owner === PLAYER)) { command(tile, info); return; }
    state.units = [];
    state.selected = tile;
  }
  function onBox(b, add) {
    const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
    const inside = myUnits().filter((u) => { const g = C.position(u), s = screenOf(g.c, g.r); return s.x >= x0 && s.x <= x1 && s.y - 14 >= y0 && s.y - 14 <= y1; });
    selectUnits(inside, add);
  }
  function onKey(code) {
    if (code === "KeyQ") { selectUnits(myUnits(), false); return true; }
    if (code === "KeyX") { if (state.units.length) C.orderStop(game, PLAYER, state.units); return true; }
    if (code === "KeyP") { setPaused(!paused); return true; }
    return false;
  }
  $("btn-select-all").addEventListener("click", () => { selectUnits(myUnits(), false); canvas.focus({ preventScroll: true }); });
  $("btn-stop").addEventListener("click", () => { const r = C.orderStop(game, PLAYER, state.units); sayUnit(r.ok ? "Stopped." : REASONS[r.reason], !r.ok); });

  $("btn-repair").addEventListener("click", () => {
    const b = buildingAt(state.selected); if (!b || b.owner !== PLAYER) return;
    const res = G.setRepair(game, PLAYER, b.id, !b.repairing);
    if (!res.ok) say(REASONS[res.reason] || (res.reason === "missing-requirement" ? "Build a Repair Facility first." : res.reason), true);
  });
  // Training buttons are rebuilt only when the selected producer changes.
  let trainFor = null;
  function trainButtons(b) {
    const key = b && b.state === "done" && b.owner === PLAYER && RULES.queueProducers.includes(b.type) ? b.id : null;
    const box = $("train-buttons");
    if (trainFor !== key) {
      trainFor = key; box.replaceChildren();
      if (key) for (const [item, def] of Object.entries(RULES.queueItems)) {
        if (!def.unit || !def.producers.includes(b.type)) continue;
        const btn = document.createElement("button");
        btn.type = "button"; btn.dataset.item = item;
        btn.innerHTML = `<span>TRAIN ${def.name.toUpperCase()}</span><small>${G.itemCost(game, PLAYER, item)} cr · ${Math.round(G.itemTime(game, PLAYER, item) * 10) / 10}s</small>`;
        btn.addEventListener("click", () => {
          const sel = buildingAt(state.selected); if (!sel) return;
          const res = G.enqueue(game, PLAYER, sel.id, item);
          say(res.ok ? `${def.name} queued.` : (REASONS[res.reason] || res.reason), !res.ok);
        });
        box.appendChild(btn);
      }
    }
    box.hidden = !key;
    if (key) for (const btn of box.children) btn.disabled = game.factions[PLAYER].credits < G.itemCost(game, PLAYER, btn.dataset.item);
  }

  function hud() {
    const f = game.factions[PLAYER];
    text("m-credits", String(Math.floor(f.credits)));
    text("m-cap", String(G.creditCap(game, PLAYER)));
    text("m-income", (G.own(game, PLAYER).filter((b) => b.state === "done").reduce((s, b) => s + RULES.buildings[b.type].income, 0) * G.mod(game, PLAYER, "income")).toFixed(1));
    text("m-units", String(myUnits().length));
    for (const [type, btn] of Object.entries(buttons)) {
      const def = RULES.buildings[type];
      const locked = def.requires && !G.own(game, PLAYER).some((b) => b.type === def.requires && b.state === "done");
      const cost = G.buildingCost(game, PLAYER, type);
      btn.disabled = !!locked || f.credits < cost;
      btn.title = locked ? `Requires ${RULES.buildings[def.requires].name}` : (f.credits < cost ? "Not enough credits" : "");
      btn.setAttribute("aria-pressed", String(state.placing === type));
    }
    state.units = state.units.filter((id) => C.unitById(game, id)); // drop units that were destroyed
    const b = buildingAt(state.selected);
    $("sel-building").hidden = !b;
    if (b) {
      const mine = b.owner === PLAYER, def = RULES.buildings[b.type];
      text("sb-name", mine ? def.name : `ENEMY ${def.name} (${factionName(b.owner)})`);
      text("sb-state", b.state === "building" ? `Building ${Math.round(100 * b.progress / def.buildTime)}%` : (b.repairing ? "Repairing" : "Complete"));
      text("sb-hp", `${Math.round(b.hp)} / ${b.maxHp}`);
      $("btn-repair").hidden = !(mine && b.state === "done");
      $("btn-repair").textContent = b.repairing ? "STOP REPAIR" : "REPAIR";
    }
    trainButtons(b || null);
    if (match) {
      text("match-time", clock(game.time));
      for (const ai of match.ais) {
        const id = ai.owner, f = game.factions[id];
        text(`opp-${id}-stance`, f.eliminated ? "ELIMINATED" : ai.stance);
        text(`opp-${id}-credits`, String(Math.floor(f.credits)));
        text(`opp-${id}-spent`, String(Math.round(ai.spent)));
        text(`opp-${id}-force`, `${G.own(game, id).length} / ${C.unitsOf(game, id).length}`);
      }
      for (const id of Object.keys(game.factions)) if (game.factions[id].eliminated && !eliminatedSeen.has(id)) {
        eliminatedSeen.add(id); if (id !== PLAYER) announce(`${factionName(id)} has been eliminated.`);
      }
    }

    const us = selectedUnits();
    $("sel-units").hidden = !us.length;
    if (us.length) {
      const counts = {}; for (const u of us) counts[u.type] = (counts[u.type] || 0) + 1;
      text("su-count", String(us.length));
      text("su-types", Object.entries(counts).map(([t, n]) => `${n} ${RULES.units[t].name}`).join(", "));
      text("su-hp", `${Math.round(us.reduce((s, u) => s + u.hp, 0))} / ${us.reduce((s, u) => s + u.maxHp, 0)}`);
    }

    const q = $("queue-list"), key = JSON.stringify(f.queue.map((x) => [x.producer, x.item, Math.floor(x.progress)]));
    if (q.dataset.key !== key) {
      q.dataset.key = key;
      q.replaceChildren();
      if (!f.queue.length) q.textContent = "Select a completed Infantry Barracks or Vehicle Factory to train units.";
      for (const item of f.queue) {
        const def = RULES.queueItems[item.item], row = document.createElement("div"); row.className = "queue-row";
        row.textContent = `${def.name} · ${item.progress >= def.time ? "waiting for space" : Math.floor(100 * item.progress / def.time) + "%"}`;
        q.appendChild(row);
      }
    }
    const lg = $("battle-log"), lkey = game.log.length + ":" + (game.log.length ? game.log[game.log.length - 1].time : 0);
    if (lg.dataset.key !== lkey) {
      lg.dataset.key = lkey; lg.replaceChildren();
      if (!game.log.length) lg.textContent = "No losses yet.";
      for (const e of game.log.slice(-6).reverse()) {
        const row = document.createElement("div"); row.className = "queue-row " + (e.owner === PLAYER ? "lost" : "won");
        row.textContent = e.name === "Faction eliminated" ? `${e.text} · ${Math.floor(e.time)}s` : `${e.owner === PLAYER ? "LOST" : "DESTROYED"} · ${e.name} · ${Math.floor(e.time)}s`;
        lg.appendChild(row);
      }
    }
  }

  // ----- match start and end -----
  function opponentRows() {
    const box = $("opponents-list"); box.replaceChildren();
    for (const ai of match.ais) {
      const id = ai.owner, f = game.factions[id], wrap = document.createElement("div"); wrap.className = "opponent";
      const head = document.createElement("div"); head.className = "opponent-name"; head.style.color = f.color; head.textContent = f.name;
      wrap.appendChild(head);
      for (const [key, name, init] of [["stance", "Stance", "—"], ["credits", "Credits", "—"], ["spent", "Total spent", "0"], ["force", "Buildings / units", "—"]]) {
        const row = document.createElement("div"); row.className = "status-row";
        const k = document.createElement("span"), v = document.createElement("b");
        k.textContent = name; v.id = `opp-${id}-${key}`; v.textContent = init; row.append(k, v); wrap.appendChild(row);
      }
      box.appendChild(wrap);
    }
  }
  function startMatch(options) {
    match = M.create(options); game = match.game;
    const mine = RULES.factions[game.factions[PLAYER].type];
    state.units = []; state.selected = null; state.placing = null; trainFor = null;
    paused = false; resultShown = false; eliminatedSeen = new Set();
    $("btn-pause").setAttribute("aria-pressed", "false"); $("btn-pause").textContent = "PAUSE (P)";
    $("player-faction").textContent = mine.name.toUpperCase(); $("player-doctrine").textContent = `${mine.doctrine} ${modLine(mine.mods)}.`;
    $("player-emblem").src = SAW.assetPath(mine.emblem);
    $("match-difficulty").textContent = SAW.ai.LEVELS[match.config.difficulty].name;
    $("match-line").textContent = `MATCH: ${match.ais.length} OPPONENT${match.ais.length > 1 ? "S" : ""} · ${SAW.ai.LEVELS[match.config.difficulty].name.toUpperCase()}`;
    $("queue-list").dataset.key = ""; $("battle-log").dataset.key = "";
    buildMenu(); opponentRows();
    const hq = G.own(game, PLAYER)[0];
    Object.assign(camera, map.toWorld(hq.c, hq.r)); camera.clamp();
    say("Choose a building, then click a tile to place it."); sayUnit("Select units, then click or right-click the map to move them, or an enemy to attack.");
    message.hidden = true; closeDialog("setup");
    announce(`Match started. You command the ${mine.name} against ${match.ais.length} opponent${match.ais.length > 1 ? "s" : ""}.`);
  }
  function showResult() {
    resultShown = true;
    const r = match.result, won = r.outcome === "victory";
    $("result-title").textContent = won ? "VICTORY" : "DEFEAT";
    $("result-sub").textContent = won ? `All opposing factions were eliminated after ${clock(r.time)}.` : `Your faction was eliminated after ${clock(r.time)}.`;
    const body = $("result-table").tBodies[0]; body.replaceChildren();
    for (const f of r.factions) {
      const row = body.insertRow();
      for (const v of [f.id === PLAYER ? `${f.name} (you)` : f.name, f.eliminated ? "Eliminated" : "Survived", f.unitsLost, f.buildingsLost, f.unitsKilled, f.buildingsKilled, f.spent]) row.insertCell().textContent = String(v);
    }
    announce(`${won ? "Victory" : "Defeat"}. ${$("result-sub").textContent}`);
    openDialog("result", "btn-again");
  }

  SAW.loadTiles().then((tiles) => {
    const ctx = canvas.getContext("2d");
    const input = SAW.createInput(canvas, { map, camera, state, onTile, onCommand: command, onBox, onKey });
    let previous = performance.now();
    message.hidden = true;
    openDialog("setup", "btn-start");

    function frame(now) {
      const seconds = Math.min((now - previous) / 1000, 0.05);
      previous = now;
      const { clientWidth: w, clientHeight: h } = canvas, ratio = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      camera.resize(w, h);
      input.update(seconds);
      if (match && !paused) M.step(match, seconds);
      if (match && match.result && !resultShown) showResult();
      const ghost = match && state.placing && state.hover
        ? { type: state.placing, tile: state.hover, ok: G.validatePlacement(game, PLAYER, state.placing, state.hover.c, state.hover.r).ok } : null;
      SAW.render(ctx, { map, data: game.data, camera, tiles, hover: state.hover, selected: state.selected, game, ghost, selectedUnits: state.units, box: state.box, reduceMotion });

      const t = state.selected, occ = buildingAt(t);
      text("coords", `GRID ${label(state.hover)}`);
      text("sel-tile", label(t));
      text("sel-ground", title(t && game.data.ground[t.r][t.c]));
      text("sel-feature", occ ? RULES.buildings[occ.type].name : title(t && game.data.feature[t.r][t.c]));
      if (match) hud();
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    SAW.debug = { get match() { return match; }, get game() { return game; }, camera, state, screenOf, startMatch, get paused() { return paused; } };
  }).catch((error) => {
    message.hidden = false;
    message.textContent = `The map could not load ${error.message}. Restore the file and reload.`;
  });
})(globalThis.SAW = globalThis.SAW || {});
