const test = require("node:test");
const assert = require("node:assert");
require("../src/map.js");
require("../src/camera.js");
const { map, createCamera } = globalThis.SAW;

test("every tile round-trips between grid and world", () => {
  for (let r = 0; r < map.SIZE; r++) for (let c = 0; c < map.SIZE; c++) {
    const p = map.toWorld(c, r);
    assert.deepStrictEqual(map.tileAt(p.x + 10, p.y + 4), { c, r });
  }
});
test("points off the map select nothing", () => assert.strictEqual(map.tileAt(0, -100), null));
test("test map is complete and deterministic", () => {
  const a = map.createMap();
  assert.deepStrictEqual(a, map.createMap());
  assert.strictEqual(a.ground.flat().length, 1024);
});
test("camera stays over the map in every direction", () => {
  const cam = createCamera(map);
  for (const [dx, dy] of [[1e6, 0], [-1e6, 0], [0, 1e6], [0, -1e6]]) {
    cam.move(dx, dy);
    const g = map.toGrid(cam.x, cam.y);
    for (const v of [g.c, g.r]) assert.ok(v >= -1e-9 && v <= map.SIZE - 1 + 1e-9);
  }
});
