/* Rule data. Every number here is a PROPOSED default awaiting user review.
   Phase 2 values are approved and unchanged. Phase 3 additions (Vehicle Factory, Guard Post, units,
   combat numbers) are proposals awaiting review. Power and supply are NOT included (not approved). */
(function (SAW) {
  "use strict";
  const RULES = {
    startingCredits: 1000,
    creditCap: 5000,            // base storage cap; each depot adds depotCapBonus
    depotCapBonus: 2000,
    repairCostPerHp: 0.5,       // credits per hit point restored
    repairRatePerSecond: 20,    // hit points restored per second by a repair facility
    queueLimit: 5,
    // buildTime in seconds, cost in credits, income in credits per second.
    buildings: {
      hq:       { name: "Headquarters",     cost: 0,   buildTime: 0,  hp: 800, income: 2, requires: null, buildable: false, color: "#d2a64c" },
      refinery: { name: "Supply Center",    cost: 400, buildTime: 12, hp: 400, income: 5, requires: "hq", buildable: true, color: "#78b99a" },
      depot:    { name: "Storage Depot",    cost: 150, buildTime: 6,  hp: 250, income: 0, requires: "hq", buildable: true, color: "#7fa6c4" },
      repair:   { name: "Repair Facility",  cost: 300, buildTime: 10, hp: 350, income: 0, requires: "refinery", buildable: true, color: "#c47f7f" },
      barracks: { name: "Infantry Barracks", cost: 250, buildTime: 10, hp: 450, income: 0, requires: "hq", buildable: true, color: "#9a8fc4" },
      // Phase 3: general ground-vehicle production and one stationary defensive installation.
      factory:  { name: "Vehicle Factory",  cost: 450, buildTime: 14, hp: 500, income: 0, requires: "barracks", buildable: true, color: "#c4a37f" },
      turret:   { name: "Guard Post",       cost: 220, buildTime: 8,  hp: 300, income: 0, requires: "barracks", buildable: true, color: "#c47fa6",
                  // Stationary ground defense: engages enemy units only, never structures.
                  attack: { range: 5.5, damage: 9, cooldown: 0.7, vs: { infantry: 1, vehicle: 0.6 } } }
    },
    // Generic queue items. They only prove the queue mechanics; no unit is created in Phase 2.
    // Phase 3 items carry `unit` (spawned on completion) and `producers` (which building may build them).
    // `drill` is kept for Phase 2 compatibility; it has no `unit`, so it still creates nothing.
    queueItems: {
      drill:    { name: "Training Order", cost: 50, time: 5 },
      rifleman: { name: "Rifleman",    cost: 60,  time: 4,  unit: "rifleman", producers: ["barracks"] },
      lancer:   { name: "Lancer",      cost: 90,  time: 6,  unit: "lancer",   producers: ["barracks"] },
      tank:     { name: "Light Tank",  cost: 180, time: 10, unit: "tank",     producers: ["factory"] }
    },
    queueProducers: ["barracks", "factory"],
    maxBuildDistance: 8,        // buildings must sit within this many tiles of an existing own building

    // Phase 3 ground units. Abstract, original numbers. speed in tiles/s, range in tiles, cooldown in s.
    // `vs` multiplies damage by the target's class: infantry, vehicle or structure.
    units: {
      rifleman: { name: "Rifleman",   class: "infantry", hp: 60,  speed: 2.4, range: 4,   damage: 7,  cooldown: 0.9, vs: { infantry: 1,   vehicle: 0.35, structure: 0.4 } },
      lancer:   { name: "Lancer",     class: "infantry", hp: 55,  speed: 2.1, range: 4.5, damage: 30, cooldown: 2.2, vs: { infantry: 0.35, vehicle: 1.4,  structure: 0.8 } },
      tank:     { name: "Light Tank", class: "vehicle",  hp: 240, speed: 2.8, range: 5,   damage: 24, cooldown: 1.5, vs: { infantry: 0.7, vehicle: 1,    structure: 1.2 } }
    },
    sightBonus: 2,              // idle units engage enemies within range + this many tiles
    spawnSearchRadius: 3,       // finished units appear on the nearest free tile within this many tiles of the producer
    unitRepair: { radius: 2.5, ratePerSecond: 15, costPerHp: 0.5 }, // idle units near a finished Repair Facility
    effectLifetime: { shot: 0.18, boom: 0.5 },
    logLimit: 30,

    /* Phase 5: playable factions. A faction changes ONLY these multipliers, identically for the player and the AI.
       Every number is a PROPOSAL awaiting review (the roadmap leaves the faction roster to the user).
       Keys: buildingCost, unitCost (credits); buildTime (construction time), trainTime (training time);
       income; structureHp; unitHp, unitDamage, unitSpeed. Missing keys mean 1. */
    factions: {
      aurelian: { name: "Aurelian Republic", short: "AUR", color: "#78b99a", emblem: "assets/factions/aurelian.svg",
                  doctrine: "Balanced combined arms. No bonuses and no penalties.", mods: {} },
      vostrian: { name: "Vostrian Dominion", short: "VOS", color: "#d96b6b", emblem: "assets/factions/vostrian.svg",
                  doctrine: "Heavy, durable formations that move slowly.", mods: { unitHp: 1.15, unitSpeed: 0.9 } },
      meridian: { name: "Meridian Compact", short: "MER", color: "#6fa0d8", emblem: "assets/factions/meridian.svg",
                  doctrine: "Industrial economy and fast construction; lightly built units.", mods: { income: 1.08, buildTime: 0.9, unitHp: 0.92 } },
      kestrel:  { name: "Kestrel Alliance", short: "KES", color: "#d8b25f", emblem: "assets/factions/kestrel.svg",
                  doctrine: "Fast, quickly trained forces; fragile structures.", mods: { unitSpeed: 1.12, trainTime: 0.9, structureHp: 0.94 } }
    },
    factionOrder: ["aurelian", "vostrian", "meridian", "kestrel"]
  };
  SAW.RULES = RULES;
})(globalThis.SAW = globalThis.SAW || {});
