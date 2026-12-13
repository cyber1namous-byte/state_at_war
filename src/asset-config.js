/* Art switch. "assets-v2-5d" = 2.5D art; "assets" = original art (the rollback). */
(function (SAW) {
  "use strict";
  SAW.ASSET_ROOT = "assets-v2-5d";
  SAW.assetPath = (p) => p.replace(/^assets\/(?=(tiles|buildings|units|factions)\/)/, (SAW.ASSET_ROOT || "assets") + "/");
})(globalThis.SAW = globalThis.SAW || {});
