// Grid geometry: Dijkstra movement ranges over terrain costs, attack rings,
// line-of-sight for ranged shots, and enemy threat coverage.

import { BOARD_W, BOARD_H, enterCost, terrainAt } from "./terrain-and-maps.js";
import { effectiveMove } from "./units-and-abilities.js";

export const key = (x, y) => `${x},${y}`;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < BOARD_W && y < BOARD_H;

export function unitAt(units, x, y) {
  return units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

// Every tile a unit can end its move on, with the cheapest path to each.
// Allies may be passed through but not stopped on; enemies block the way.
export function movementRange(mission, units, unit, tideIndex) {
  const budget = effectiveMove(unit);
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length > 0) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBoard(nx, ny)) continue;
      const step = enterCost(mission, nx, ny, tideIndex, unit);
      if (step === Infinity) continue;
      const occupant = unitAt(units, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const total = cur.cost + step;
      if (total > budget) continue;
      if (total < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), total);
        prev.set(key(nx, ny), key(cur.x, cur.y));
        frontier.push({ x: nx, y: ny, cost: total });
      }
    }
  }
  const tiles = new Map();
  for (const [k, cost] of dist) {
    const [x, y] = k.split(",").map(Number);
    const occupant = unitAt(units, x, y);
    if (occupant && occupant !== unit) continue; // cannot stop on anyone
    const path = [];
    let cursor = k;
    while (cursor) {
      const [px, py] = cursor.split(",").map(Number);
      path.unshift({ x: px, y: py });
      cursor = prev.get(cursor);
    }
    tiles.set(k, { x, y, cost, path });
  }
  return tiles;
}

// Tiles a unit could attack from a given position: the Manhattan ring
// between rangeMin and rangeMax, minus shots blocked by rock or deep water.
export function attackTilesFrom(mission, unit, fromX, fromY) {
  const tiles = [];
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      const d = manhattan(fromX, fromY, x, y);
      if (d < unit.rangeMin || d > unit.rangeMax) continue;
      if (d > 1 && !hasLineOfSight(mission, fromX, fromY, x, y)) continue;
      tiles.push({ x, y });
    }
  }
  return tiles;
}

export function canAttackFrom(mission, unit, fromX, fromY, target) {
  const d = manhattan(fromX, fromY, target.x, target.y);
  if (d < unit.rangeMin || d > unit.rangeMax) return false;
  if (d > 1 && !hasLineOfSight(mission, fromX, fromY, target.x, target.y)) return false;
  return true;
}

// Sample the line between tile centres; high rock and deep channels block
// ranged shots, everything else (reef, kelp, units) does not.
export function hasLineOfSight(mission, ax, ay, bx, by) {
  const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay)) * 4;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = Math.round(ax + (bx - ax) * t);
    const y = Math.round(ay + (by - ay) * t);
    if ((x === ax && y === ay) || (x === bx && y === by)) continue;
    const terrain = terrainAt(mission, x, y);
    if (terrain && (terrain.high || terrain.blocksShot)) return false;
  }
  return true;
}

// Union of every tile any living enemy could attack next activation:
// reachable move tiles expanded by each enemy's attack ring.
export function threatTiles(mission, units, tideIndex) {
  const threatened = new Set();
  for (const enemy of units) {
    if (!enemy.alive || enemy.side !== "enemy") continue;
    const reach = movementRange(mission, units, enemy, tideIndex);
    for (const tile of reach.values()) {
      for (const shot of attackTilesFrom(mission, enemy, tile.x, tile.y)) {
        threatened.add(key(shot.x, shot.y));
      }
    }
  }
  return threatened;
}

// First free tile stepping from (x,y) in a direction, for pushes and pulls.
export function stepTile(mission, units, x, y, dx, dy, tideIndex, mover) {
  const nx = x + dx, ny = y + dy;
  if (!inBoard(nx, ny)) return null;
  if (enterCost(mission, nx, ny, tideIndex, mover) === Infinity) return null;
  if (unitAt(units, nx, ny)) return null;
  return { x: nx, y: ny };
}
