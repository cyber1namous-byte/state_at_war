/* Draws ground, then highlights, then features, buildings and units (back to front), then effects,
   the placement ghost and the selection box. */
(function (SAW) {
  "use strict";
  SAW.render = (ctx, { map, data, camera, tiles, hover, selected, game, ghost, selectedUnits, box, reduceMotion }) => {
    const { TILE_W: w, TILE_H: h } = map;
    const sel = new Set(selectedUnits || []);
    const colorOf = (owner) => (game.factions[owner] && game.factions[owner].color) || "#e8eef2";
    ctx.clearRect(0, 0, camera.width, camera.height);
    const visible = [];
    const onScreen = (s) => !(s.x < -w || s.y < -h * 3 || s.x > camera.width + w || s.y > camera.height + h * 2);
    for (let r = 0; r < data.size; r++) {
      for (let c = 0; c < data.size; c++) {
        const p = map.toWorld(c, r), s = camera.worldToScreen(p.x, p.y);
        if (!onScreen(s)) continue;
        ctx.drawImage(tiles[data.ground[r][c]], s.x - w / 2, s.y - h / 2, w, h);
        if (data.feature[r][c]) visible.push({ depth: c + r, kind: "feature", name: data.feature[r][c], s });
      }
    }
    for (const b of game.buildings) {
      const p = map.toWorld(b.c, b.r), s = camera.worldToScreen(p.x, p.y);
      if (onScreen(s)) visible.push({ depth: b.c + b.r, kind: "building", b, s });
    }
    for (const u of game.units) {
      const g = SAW.combat.position(u), p = map.toWorld(g.c, g.r), s = camera.worldToScreen(p.x, p.y);
      if (onScreen(s)) visible.push({ depth: g.c + g.r + 0.01, kind: "unit", u, s });
    }
    const diamond = (s, scale) => {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y - h / 2 * scale); ctx.lineTo(s.x + w / 2 * scale, s.y);
      ctx.lineTo(s.x, s.y + h / 2 * scale); ctx.lineTo(s.x - w / 2 * scale, s.y);
      ctx.closePath();
    };
    const outline = (tile, color, width) => {
      if (!tile) return;
      const p = map.toWorld(tile.c, tile.r), s = camera.worldToScreen(p.x, p.y);
      diamond(s, 1); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    const bar = (x, y, wide, frac, color) => {
      ctx.fillStyle = "#0b1117"; ctx.fillRect(x - wide / 2 - 1, y, wide + 2, 5);
      ctx.fillStyle = color; ctx.fillRect(x - wide / 2, y + 1, wide * Math.max(0, Math.min(1, frac)), 3);
    };
    outline(hover, "#e8eef2", 1);
    visible.sort((a, b) => a.depth - b.depth);
    for (const v of visible) {
      if (v.kind === "feature") {
        // Features are 48px tall, anchored to the bottom of their tile.
        ctx.drawImage(tiles[v.name], v.s.x - w / 2, v.s.y + h / 2 - 48, w, 48);
        continue;
      }
      if (v.kind === "unit") {
        const u = v.u, def = SAW.RULES.units[u.type], x = v.s.x, y = v.s.y;
        ctx.fillStyle = colorOf(u.owner); ctx.globalAlpha = 0.75;
        ctx.beginPath(); ctx.ellipse(x, y + 4, 12, 5, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        if (sel.has(u.id)) { ctx.strokeStyle = "#f0bd55"; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + 4, 15, 7, 0, 0, Math.PI * 2); ctx.stroke(); }
        ctx.drawImage(tiles["u-" + u.type], x - 16, y - 34, 32, 40);
        if (u.hp < u.maxHp || sel.has(u.id)) bar(x, y - 38, 24, u.hp / u.maxHp, u.hp / u.maxHp > 0.4 ? "#78b99a" : "#d96b6b");
        continue;
      }
      const b = v.b, top = v.s.y + h / 2 - 80;
      // Owner marker on the tile under the building (the building art itself is not tinted).
      ctx.globalAlpha = 0.28; ctx.fillStyle = colorOf(b.owner); diamond(v.s, 1); ctx.fill();
      ctx.globalAlpha = 0.9; ctx.strokeStyle = colorOf(b.owner); ctx.lineWidth = 2; diamond(v.s, 0.92); ctx.stroke();
      ctx.globalAlpha = b.state === "building" ? 0.45 + 0.5 * (b.progress / Math.max(1e-9, SAW.RULES.buildings[b.type].buildTime)) : 1;
      ctx.drawImage(tiles["b-" + b.type], v.s.x - w / 2, top, w, 80);
      ctx.globalAlpha = 1;
      if (b.state === "building" || b.hp < b.maxHp) {
        const frac = b.state === "building" ? b.progress / SAW.RULES.buildings[b.type].buildTime : b.hp / b.maxHp;
        ctx.fillStyle = "#0b1117"; ctx.fillRect(v.s.x - 18, top + 14, 36, 5);
        ctx.fillStyle = b.state === "building" ? "#f0bd55" : "#78b99a"; ctx.fillRect(v.s.x - 17, top + 15, 34 * Math.max(0, Math.min(1, frac)), 3);
        if (b.state === "done" && b.hp < b.maxHp * 0.4) { ctx.fillStyle = "#d96b6b"; ctx.fillRect(v.s.x - 17, top + 15, 34 * Math.max(0, b.hp / b.maxHp), 3); }
      }
    }
    // Battlefield feedback: tracers and explosions.
    const at = (g, lift) => { const p = map.toWorld(g.c, g.r), s = camera.worldToScreen(p.x, p.y); return { x: s.x, y: s.y - lift }; };
    for (const e of game.effects) {
      const k = e.age / e.ttl;
      if (e.kind === "shot") {
        const a = at(e.from, 18), b = at(e.to, 14);
        ctx.globalAlpha = 1 - k; ctx.strokeStyle = "#ffe9a8"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(a.x + (b.x - a.x) * Math.min(1, k * 3 + 0.35), a.y + (b.y - a.y) * Math.min(1, k * 3 + 0.35)); ctx.stroke();
        const flash = tiles["fx-muzzle-flash"];
        if (flash) ctx.drawImage(flash, a.x - 6, a.y - 6, 12, 12);
        else { ctx.fillStyle = "#fff3c4"; ctx.beginPath(); ctx.arc(a.x, a.y, 3 * (1 - k), 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = 1;
      } else if (e.kind === "boom") {
        // Phase 5: with prefers-reduced-motion the blast keeps a fixed size and does not pulse or fade.
        const p = at(e, e.big ? 22 : 12), radius = (e.big ? 34 : 20) * (reduceMotion ? 0.8 : 0.3 + 0.7 * k);
        ctx.globalAlpha = reduceMotion ? 0.7 : 1 - k;
        const blast = tiles["fx-explosion"], smoke = tiles["fx-smoke"];
        if (blast) {
          ctx.drawImage(blast, p.x - radius, p.y - radius, radius * 2, radius * 2);
          if (smoke && e.big && !reduceMotion) {
            ctx.globalAlpha = 0.7 * Math.sin(Math.PI * k);
            ctx.drawImage(smoke, p.x - radius, p.y - radius - 16 * k, radius * 2, radius * 2);
          }
        } else {
          ctx.fillStyle = "#f0a24a"; ctx.beginPath(); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff0c0"; ctx.beginPath(); ctx.arc(p.x, p.y, radius * 0.5, 0, Math.PI * 2); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    }
    if (ghost) {
      const p = map.toWorld(ghost.tile.c, ghost.tile.r), s = camera.worldToScreen(p.x, p.y);
      ctx.globalAlpha = 0.55;
      ctx.drawImage(tiles["b-" + ghost.type], s.x - w / 2, s.y + h / 2 - 80, w, 80);
      ctx.globalAlpha = 1;
      outline(ghost.tile, ghost.ok ? "#78b99a" : "#d96b6b", 3);
    }
    outline(selected, "#f0bd55", 3);
    if (box) {
      ctx.strokeStyle = "#f0bd55"; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
      ctx.strokeRect(Math.min(box.x0, box.x1), Math.min(box.y0, box.y1), Math.abs(box.x1 - box.x0), Math.abs(box.y1 - box.y0));
      ctx.setLineDash([]);
    }
  };
})(globalThis.SAW = globalThis.SAW || {});
