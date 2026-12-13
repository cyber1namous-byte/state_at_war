/* Loads terrain, building and unit images; rejects with the path of any file that fails. */
(function (SAW) {
  "use strict";
  const FILES = [
    ...["grass", "sand", "water", "rock", "forest"].map((n) => [n, `assets/tiles/${n}.svg`]),
    ...["hq", "refinery", "depot", "repair", "barracks", "factory", "turret"].map((n) => [`b-${n}`, `assets/buildings/${n}.svg`]),
    ...["rifleman", "lancer", "tank"].map((n) => [`u-${n}`, `assets/units/${n}.svg`])
  ];
  SAW.loadTiles = () => Promise.all(FILES.map(([key, path]) =>
    new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve([key, img]);
      img.onerror = () => reject(new Error(path));
      img.src = path;
    }))).then(Object.fromEntries);
})(globalThis.SAW = globalThis.SAW || {});
