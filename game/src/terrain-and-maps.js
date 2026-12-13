// Terrain rules, the tide cycle, and the three hand-made missions.
// The tide is the core of Tidebell Wardens: every full round it turns, and
// the shallows that carry units at Low tide flood shut at High tide.

export const BOARD_W = 12;
export const BOARD_H = 9;

export const TIDE_PHASES = [
  { name: "LOW", pips: 1, shallowCost: 1, note: "Shallows are walkable · next: Rising" },
  { name: "RISING", pips: 2, shallowCost: 2, note: "Shallows are slow (cost 2) · next: HIGH floods them" },
  { name: "HIGH", pips: 4, shallowCost: Infinity, note: "Shallows FLOODED — impassable · next: Falling" },
  { name: "FALLING", pips: 3, shallowCost: 2, note: "Shallows are slow (cost 2) · next: Low" },
];

// Terrain keyed by the character used in the mission grids below.
// cover: hit penalty for an attacker shooting a unit standing here.
// guard: damage subtracted from hits on a unit standing here.
// high:  attacking from here gains hit and damage; blocks ranged shots.
export const TERRAIN = {
  ".": { name: "Planks", cost: 1, cover: 0, guard: 0,
         desc: "Harbour planks. Plain ground, cost 1 to cross." },
  "r": { name: "Reef", cost: 2, cover: 20, guard: 1,
         desc: "Jagged reef. Cost 2 to cross; a unit here is 20 harder to hit and takes 1 less damage." },
  "k": { name: "Kelp bed", cost: 2, cover: 10, guard: 0,
         desc: "Thick kelp. Cost 2 to cross; a unit here is 10 harder to hit." },
  "^": { name: "High rock", cost: 2, cover: 0, guard: 0, high: true,
         desc: "High rock. Cost 2; attacking from here gains +10 hit and +1 damage. Blocks ranged shots." },
  "~": { name: "Shallows", cost: 1, cover: 0, guard: 0, shallow: true,
         desc: "Shallows, ruled by the tide: cost 1 at Low, 2 while Rising/Falling, flooded shut at High." },
  "#": { name: "Deep channel", cost: Infinity, cover: 0, guard: 0, blocksShot: true,
         desc: "Deep channel. Never walkable, and it blocks ranged shots across it." },
  "B": { name: "Beacon stone", cost: 1, cover: 10, guard: 0,
         desc: "Beacon stone. A warden standing here mends 3 HP each round; 10 harder to hit." },
};

export function terrainAt(mission, x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return TERRAIN[mission.grid[y][x]];
}

export function terrainCharAt(mission, x, y) {
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return "#";
  return mission.grid[y][x];
}

// Movement cost of entering a tile under the current tide; Infinity = shut.
export function enterCost(mission, x, y, tideIndex, unit) {
  const t = terrainAt(mission, x, y);
  if (!t) return Infinity;
  if (unit && unit.flying) return t.cost === Infinity ? Infinity : 1;
  if (t.shallow) return TIDE_PHASES[tideIndex].shallowCost;
  return t.cost;
}

export function isFlooded(mission, x, y, tideIndex) {
  const t = terrainAt(mission, x, y);
  return Boolean(t && t.shallow && TIDE_PHASES[tideIndex].shallowCost === Infinity);
}

// Three hand-made missions with different goals: rout, defend, boss hunt.
// Grid characters are the TERRAIN keys above. Palettes re-light the same
// terrain for dawn, dusk and night so each mission reads at a glance.
export const MISSIONS = [
  {
    id: "first-bell",
    title: "First Bell at Low Water",
    goalLabel: "VICTORY",
    goalText: "Defeat every fog husk",
    desc: "Dawn. Six fog creatures are crossing the shallows. Rout them before the tide turns against you.",
    objective: "rout",
    seed: 20261214,
    palette: { plank: "#c9a86a", plankDark: "#a9854e", water: "#1d7fa8", deep: "#0d4a6e",
               shallow: "#7fd4ea", reef: "#8a7f72", kelp: "#2e7d5b", rock: "#9aa3a8", sky: "#14506b" },
    grid: [
      "....~#...r..",
      ".r..^~.k....",
      "...k.~~.^r..",
      "..r..~#..kk.",
      ".k....rr....",
      "....k~#..r..",
      ".^...~~...k.",
      "...r.~.k..r.",
      "..k..~#.....",
    ],
    players: [
      ["bellwarden", 2, 4], ["harpooner", 1, 2], ["lanternist", 2, 6],
      ["tidecaller", 1, 7], ["skimmer", 6, 4],
    ],
    enemies: [
      ["husk", 7, 4], ["husk", 8, 2], ["spitter", 10, 1],
      ["wraith", 9, 6], ["brute", 10, 4], ["husk", 8, 7],
    ],
    intro: [
      "Dawn bell rung. The fog is coming over the shallows.",
      "Skimmer scouted ahead onto the reef bridge — a husk is right there.",
      "Watch the tide gauge: at HIGH the shallows flood shut.",
    ],
  },
  {
    id: "hold-the-beacon",
    title: "Hold the Beacon",
    goalLabel: "VICTORY",
    goalText: "Keep the beacon lit for 6 rounds",
    desc: "Dusk. The fog wants the beacon dark. Defend the beacon stone for 6 rounds — or rout them all.",
    objective: "defend",
    surviveRounds: 6,
    seed: 77031,
    palette: { plank: "#b98a5e", plankDark: "#8f653f", water: "#2a5f8a", deep: "#173d63",
               shallow: "#6fb7d9", reef: "#7d6a5e", kelp: "#256b4a", rock: "#8d8a94", sky: "#3a3a63" },
    grid: [
      "..k..r.~.k..",
      ".r...k~...r.",
      "...^..~.kk..",
      ".k....~..r..",
      "..B...~~....",
      ".k....~..k..",
      "...r..~.^...",
      "..k...~~..r.",
      ".r..k..~....",
    ],
    players: [
      ["bellwarden", 3, 4], ["harpooner", 2, 2], ["lanternist", 1, 4],
      ["tidecaller", 2, 6], ["skimmer", 4, 4],
    ],
    enemies: [
      ["husk", 8, 3], ["husk", 8, 5], ["spitter", 11, 2], ["wraith", 10, 4],
      ["brute", 11, 6], ["husk", 9, 7], ["spitter", 10, 1],
    ],
    beacon: { x: 2, y: 4, hp: 24 },
    reinforcements: [
      { round: 3, kind: "husk", x: 11, y: 0 },
      { round: 3, kind: "wraith", x: 11, y: 8 },
      { round: 5, kind: "spitter", x: 11, y: 4 },
    ],
    intro: [
      "Dusk. If the beacon goes dark, the harbour is lost.",
      "Fog creatures will make for the beacon stone — body-block them.",
      "Hold 6 rounds, or rout the fog outright.",
    ],
  },
  {
    id: "drowned-bell",
    title: "Silence the Drowned Bell",
    goalLabel: "VICTORY",
    goalText: "Defeat the Drowned Bellkeeper",
    desc: "Night. Something huge rings a bell under the water. Kill the Bellkeeper; its servants do not matter.",
    objective: "boss",
    seed: 99173,
    palette: { plank: "#8d7a68", plankDark: "#6b5847", water: "#1c4a72", deep: "#0a2c4c",
               shallow: "#5ea8cc", reef: "#6a6474", kelp: "#1f5c46", rock: "#7e8894", sky: "#1c2447" },
    grid: [
      ".k..#....r..",
      "...r#..k....",
      ".^..~~..^r..",
      "..k.~#...k..",
      "....~~..B...",
      "..r.~#..k...",
      ".k..~~...^..",
      "...^#..r....",
      "..k.#....k..",
    ],
    players: [
      ["bellwarden", 2, 4], ["harpooner", 1, 2], ["lanternist", 2, 6],
      ["tidecaller", 1, 7], ["skimmer", 4, 4],
    ],
    enemies: [
      ["bellkeeper", 8, 4], ["husk", 7, 2], ["spitter", 10, 2],
      ["wraith", 7, 6], ["brute", 10, 6], ["husk", 7, 4], ["spitter", 10, 7],
    ],
    intro: [
      "Night. A bell tolls under the water, and the fog answers.",
      "Only the Drowned Bellkeeper must die. Its toll shakes the shallows.",
      "Use the high rocks and reef — and mind the flooding tide.",
    ],
  },
];
