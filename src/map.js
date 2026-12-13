/* Test map, terrain layers and the isometric grid model. */
(function (SAW) {
  "use strict";
  const TILE_W = 64, TILE_H = 32, SIZE = 32;

  // Grid (column, row) -> world position of the tile centre.
  const toWorld = (c, r) => ({ x: (c - r) * TILE_W / 2, y: (c + r) * TILE_H / 2 });
  // World position -> fractional grid position (tile centres are integers).
  const toGrid = (x, y) => {
    const a = x / (TILE_W / 2), b = y / (TILE_H / 2);
    return { c: (a + b) / 2, r: (b - a) / 2 };
  };
  const inside = (c, r) => c >= 0 && r >= 0 && c < SIZE && r < SIZE;
  const tileAt = (x, y) => {
    const g = toGrid(x, y), c = Math.round(g.c) + 0, r = Math.round(g.r) + 0; // +0 turns -0 into 0
    return inside(c, r) ? { c, r } : null;
  };

  // Deterministic test map: a ground layer and a feature layer.
  // Phase 5: createMap({ fords: true }) adds two sand crossings over the river so that all four start
  // positions are connected by land. createMap() without options is unchanged from Phase 1.
  const FORD_COLUMNS = [9, 10, 21, 22];
  function createMap(options) {
    const ground = [], feature = [];
    for (let r = 0; r < SIZE; r++) {
      ground.push([]); feature.push([]);
      for (let c = 0; c < SIZE; c++) {
        const river = Math.abs(r - (17 + Math.round(3 * Math.sin(c / 5))));
        const g = river <= 1 ? "water" : river === 2 ? "sand" : "grass";
        let f = null;
        if (g === "grass" && Math.abs(c - r - 9) <= 1 && r > 2 && r < 11) f = "rock";
        else if (g === "grass" && (c * 7 + r * 13) % 11 === 0) f = "forest";
        ground[r].push(g); feature[r].push(f);
      }
    }
    if (options && options.fords) {
      for (const c of FORD_COLUMNS) {
        const centre = 17 + Math.round(3 * Math.sin(c / 5));
        for (let r = centre - 2; r <= centre + 2; r++) { ground[r][c] = "sand"; feature[r][c] = null; }
      }
    }
    return { size: SIZE, ground, feature };
  }
  SAW.map = { TILE_W, TILE_H, SIZE, FORD_COLUMNS, toWorld, toGrid, inside, tileAt, createMap };
})(globalThis.SAW = globalThis.SAW || {});
