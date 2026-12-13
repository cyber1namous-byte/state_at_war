/* Pointer drag / click selection, keyboard panning, and (Phase 3) shift-drag box select, right-click orders
   and command hotkeys. Dragging without Shift still pans the camera exactly as in Phase 1. */
(function (SAW) {
  "use strict";
  const KEYS = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };

  SAW.createInput = (canvas, { map, camera, state, onTile, onCommand, onBox, onKey }) => {
    const held = new Set();
    let drag = null;
    const local = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; };
    const pick = (p) => { const w = camera.screenToWorld(p.x, p.y); return map.tileAt(w.x, w.y); };

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || drag) return;
      const p = local(e);
      drag = { id: e.pointerId, start: p, last: p, moved: false, box: !!(e.shiftKey && onBox) };
      canvas.setPointerCapture(e.pointerId);
      canvas.focus({ preventScroll: true });
    });
    canvas.addEventListener("pointermove", (e) => {
      const p = local(e);
      if (drag && drag.id === e.pointerId) {
        if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 6) drag.moved = true;
        if (drag.moved && drag.box) state.box = { x0: drag.start.x, y0: drag.start.y, x1: p.x, y1: p.y };
        else if (drag.moved) camera.move(drag.last.x - p.x, drag.last.y - p.y);
        drag.last = p;
      }
      state.pointer = p;
    });
    canvas.addEventListener("pointerup", (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const p = local(e);
      if (drag.box && drag.moved) onBox({ x0: drag.start.x, y0: drag.start.y, x1: p.x, y1: p.y }, e.shiftKey);
      else if (!drag.moved) {
        const t = pick(p);
        if (onTile) onTile(t, { screen: p, shift: e.shiftKey }); else state.selected = t;
      }
      state.box = null; drag = null;
    });
    canvas.addEventListener("pointercancel", () => { drag = null; state.box = null; state.pointer = null; });
    canvas.addEventListener("pointerleave", () => { state.pointer = null; });
    canvas.addEventListener("contextmenu", (e) => {
      if (!onCommand) return;
      e.preventDefault();
      const p = local(e); onCommand(pick(p), { screen: p });
    });
    canvas.addEventListener("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "Escape") {
        if (state.placing) state.placing = null;
        else if (state.units && state.units.length) state.units = [];
        else state.selected = null;
      }
      if (KEYS[e.code]) { held.add(e.code); e.preventDefault(); }
      else if (onKey && onKey(e.code)) e.preventDefault();
    });
    window.addEventListener("keyup", (e) => held.delete(e.code));
    canvas.addEventListener("blur", () => held.clear());
    window.addEventListener("blur", () => { held.clear(); drag = null; state.box = null; });

    return {
      update(seconds) {
        let dx = 0, dy = 0;
        for (const code of held) { dx += KEYS[code][0]; dy += KEYS[code][1]; }
        const length = Math.hypot(dx, dy);
        if (length) camera.move(dx / length * 480 * seconds, dy / length * 480 * seconds);
        state.hover = state.pointer ? pick(state.pointer) : null;
      }
    };
  };
})(globalThis.SAW = globalThis.SAW || {});
