/* Loads terrain, building and unit images; rejects with the path of any file that fails. */
(function (SAW) {
  "use strict";
  const FILES = [
    ...["grass", "sand", "water", "rock", "forest"].map((n) => [n, `assets/tiles/${n}.svg`]),
    ...["hq", "refinery", "depot", "repair", "barracks", "factory", "turret"].map((n) => [`b-${n}`, `assets/buildings/${n}.svg`]),
    ...["rifleman", "lancer", "tank"].map((n) => [`u-${n}`, `assets/units/${n}.svg`])
  ];
  // Effect art exists only in the 2.5D set; the original set keeps the drawn circles.
  if (SAW.ASSET_ROOT === "assets-v2-5d") FILES.push(...["explosion", "smoke", "muzzle-flash"].map((n) => [`fx-${n}`, `assets-v2-5d/effects/${n}.svg`]));
  SAW.loadTiles = () => Promise.all(FILES.map(([key, path]) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve([key, img]);
      img.onerror = () => reject(new Error(img.src));
      img.src = SAW.assetPath ? SAW.assetPath(path) : path;
    }))).then(Object.fromEntries);
})(globalThis.SAW = globalThis.SAW || {});
