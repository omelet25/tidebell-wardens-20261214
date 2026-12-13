// Warden classes and fog creatures: stats, silhouettes and signature abilities.
// Each warden class has a distinct outline (shield-bell, harpoon, lantern,
// wave-crest staff, twin blades) so classes read even when shrunk.

export const WARDEN_CLASSES = {
  bellwarden: {
    name: "Bellwarden", icon: "🔔", color: "#f4c95d", dark: "#8a6414",
    hp: 32, move: 4, rangeMin: 1, rangeMax: 1, atk: 9, hit: 86, speed: 5,
    role: "Armoured front line. Shoves enemies into bad ground.",
    ability: { id: "shove", name: "Bell Shove", cooldown: 2, target: "adjacent-enemy",
      desc: "Slam an adjacent enemy for 4 damage and push it 1 tile. Pushed into deep water or a wall: +4 damage." },
  },
  harpooner: {
    name: "Harpooner", icon: "🪝", color: "#57c8e8", dark: "#1d6a86",
    hp: 23, move: 4, rangeMin: 2, rangeMax: 3, atk: 8, hit: 84, speed: 7,
    role: "Long harpoon, range 2–3. Reels enemies out of cover.",
    ability: { id: "reel", name: "Reel In", cooldown: 3, target: "ranged-enemy",
      desc: "Hook an enemy at range 2–3 for 3 damage and drag it 2 tiles toward you — out of reef cover, into the shallows." },
  },
  lanternist: {
    name: "Lanternist", icon: "🏮", color: "#ffb84d", dark: "#96560f",
    hp: 21, move: 4, rangeMin: 1, rangeMax: 2, atk: 6, hit: 87, speed: 6,
    role: "Healer whose flare marks targets Lit (+20 to be hit).",
    ability: { id: "mend", name: "Mend", cooldown: 2, target: "ally",
      desc: "Restore 11 HP to an ally within 3 tiles and wash away Soaked. Healing keeps the front line standing." },
  },
  tidecaller: {
    name: "Tidecaller", icon: "🌊", color: "#4de8c2", dark: "#14705c",
    hp: 22, move: 4, rangeMin: 2, rangeMax: 3, atk: 7, hit: 80, speed: 4,
    role: "Calls the water itself: splash damage, Soaked, tide control.",
    ability: { id: "surge", name: "Surge", cooldown: 3, target: "tile",
      desc: "A wave crashes on a tile at range 2–3: 6 damage and Soaked to every enemy in a cross, and the tide turns one phase early." },
  },
  skimmer: {
    name: "Skimmer", icon: "🗡️", color: "#c2f26d", dark: "#4d7a1d",
    hp: 24, move: 6, rangeMin: 1, rangeMax: 1, atk: 7, hit: 90, speed: 9,
    role: "Fastest on the board. Darts in, cuts twice, darts out.",
    ability: { id: "twincut", name: "Twin Cut", cooldown: 2, target: "adjacent-enemy",
      desc: "Two quick cuts at an adjacent enemy, 4 damage each at 90 hit. Flanking makes both bite harder." },
  },
};

export const WARDEN_ORDER = ["bellwarden", "harpooner", "lanternist", "tidecaller", "skimmer"];
export const WARDEN_NAMES = {
  bellwarden: "Mara", harpooner: "Ivo", lanternist: "Sella",
  tidecaller: "Nix", skimmer: "Pell",
};

// The fog side: four creature kinds plus the boss. Enemy outlines are hunched,
// bulbous or tattered where wardens stand upright, so sides never blur.
export const ENEMY_KINDS = {
  husk: {
    name: "Fog Husk", icon: "👤", color: "#b8c4cc", dark: "#4a565e",
    hp: 12, move: 4, rangeMin: 1, rangeMax: 1, atk: 5, hit: 74, speed: 5,
    role: "A drowned shape with claws. Walks at the nearest warden and rakes.",
  },
  spitter: {
    name: "Brine Spitter", icon: "🐚", color: "#9fd66d", dark: "#4a6e2a",
    hp: 11, move: 3, rangeMin: 2, rangeMax: 3, atk: 4, hit: 71, speed: 6,
    role: "Lobs brine from range 2–3. Its hits leave wardens Soaked: slower, worse aim.",
    soaksOnHit: true,
  },
  wraith: {
    name: "Kelp Wraith", icon: "👻", color: "#a8e6e0", dark: "#3a6e6a",
    hp: 13, move: 6, rangeMin: 1, rangeMax: 1, atk: 6, hit: 83, speed: 8,
    role: "Drifts over reef and kelp as if they were planks. Fast and hard to pin down.",
    flying: true,
  },
  brute: {
    name: "Ballast Brute", icon: "🦀", color: "#e88a5c", dark: "#7a3a1d",
    hp: 26, move: 3, rangeMin: 1, rangeMax: 1, atk: 8, hit: 69, speed: 3,
    role: "A walking anchor. Its hits shove wardens 1 tile — mind the deep channel behind you.",
    shovesOnHit: true,
  },
  bellkeeper: {
    name: "Drowned Bellkeeper", icon: "🛎️", color: "#d8b45c", dark: "#5c4a1d",
    hp: 40, move: 3, rangeMin: 1, rangeMax: 2, atk: 8, hit: 79, speed: 6,
    role: "Boss. Every third turn it tolls: 4 damage and Soaked to every warden within 2 tiles.",
    boss: true,
  },
};

let nextUnitId = 1;

export function makeWarden(classId, x, y) {
  const c = WARDEN_CLASSES[classId];
  return {
    id: nextUnitId++, side: "player", kind: classId,
    name: WARDEN_NAMES[classId], className: c.name, icon: c.icon,
    color: c.color, dark: c.dark, x, y,
    hp: c.hp, maxHp: c.hp, move: c.move, rangeMin: c.rangeMin, rangeMax: c.rangeMax,
    atk: c.atk, hit: c.hit, speed: c.speed, ability: c.ability,
    cooldown: 0, soaked: 0, lit: 0, delayed: false, alive: true, flying: false,
    turnsTaken: 0,
  };
}

export function makeEnemy(kindId, x, y) {
  const c = ENEMY_KINDS[kindId];
  return {
    id: nextUnitId++, side: "enemy", kind: kindId,
    name: c.name, className: c.name, icon: c.icon,
    color: c.color, dark: c.dark, x, y,
    hp: c.hp, maxHp: c.hp, move: c.move, rangeMin: c.rangeMin, rangeMax: c.rangeMax,
    atk: c.atk, hit: c.hit, speed: c.speed, ability: null,
    cooldown: 0, soaked: 0, lit: 0, delayed: false, alive: true,
    flying: Boolean(c.flying), boss: Boolean(c.boss),
    soaksOnHit: Boolean(c.soaksOnHit), shovesOnHit: Boolean(c.shovesOnHit),
    turnsTaken: 0,
  };
}

export function makeBeacon(x, y, hp) {
  return {
    id: nextUnitId++, side: "beacon", kind: "beacon",
    name: "Beacon", className: "Beacon stone", icon: "🗼",
    color: "#ffd968", dark: "#8a6414", x, y,
    hp, maxHp: hp, move: 0, rangeMin: 0, rangeMax: 0,
    atk: 0, hit: 0, speed: 0, ability: null,
    cooldown: 0, soaked: 0, lit: 0, delayed: false, alive: true, flying: false,
    turnsTaken: 0,
  };
}

// Effective movement after status effects; Soaked legs drag in the water.
export function effectiveMove(unit) {
  return Math.max(1, unit.move - (unit.soaked > 0 ? 2 : 0));
}

export function statusText(unit) {
  const parts = [];
  if (unit.soaked > 0) parts.push(`💧 Soaked ${unit.soaked} (move −2, hit −15)`);
  if (unit.lit > 0) parts.push(`🏮 Lit ${unit.lit} (+20 to be hit)`);
  if (unit.cooldown > 0 && unit.ability) parts.push(`${unit.ability.name} ready in ${unit.cooldown}`);
  return parts.join(" · ");
}
