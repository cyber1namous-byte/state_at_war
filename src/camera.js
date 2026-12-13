/* Camera: the world point at the centre of the viewport, kept over the map. */
(function (SAW) {
  "use strict";
  function createCamera(map) {
    const cam = { x: 0, y: 0, width: 0, height: 0 };
    const limit = (v) => Math.min(map.SIZE - 1, Math.max(0, v));
    cam.clamp = () => {
      const g = map.toGrid(cam.x, cam.y);
      Object.assign(cam, map.toWorld(limit(g.c), limit(g.r)));
    };
    cam.move = (dx, dy) => { cam.x += dx; cam.y += dy; cam.clamp(); };
    cam.resize = (w, h) => { cam.width = w; cam.height = h; };
    cam.screenToWorld = (sx, sy) => ({ x: sx - cam.width / 2 + cam.x, y: sy - cam.height / 2 + cam.y });
    cam.worldToScreen = (x, y) => ({ x: x - cam.x + cam.width / 2, y: y - cam.y + cam.height / 2 });
    Object.assign(cam, map.toWorld((map.SIZE - 1) / 2, (map.SIZE - 1) / 2));
    return cam;
  }
  SAW.createCamera = createCamera;
})(globalThis.SAW = globalThis.SAW || {});
