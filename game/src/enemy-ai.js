// Enemy planning: every fog creature scores each tile it can reach against
// each target it could strike from there — expected damage, kills, cover,
// high ground, the beacon's value, and how exposed the tile leaves it.
// The boss also weighs its bell toll. The chosen plan is then animated.

import { terrainAt } from "./terrain-and-maps.js";
import { movementRange, canAttackFrom, manhattan, attackTilesFrom } from "./pathfinding.js";
import { forecastAttack, expectedDamage } from "./combat-forecast.js";

function tileSafety(mission, units, enemy, tile, tideIndex) {
  // Rough danger: wardens who could move-and-strike this tile next round.
  let danger = 0;
  for (const warden of units) {
    if (!warden.alive || warden.side !== "player") continue;
    const reach = warden.move + warden.rangeMax;
    if (manhattan(warden.x, warden.y, tile.x, tile.y) <= reach) danger += warden.atk * 0.16;
  }
  const terrain = terrainAt(mission, tile.x, tile.y);
  let bonus = 0;
  if (terrain) {
    bonus += terrain.cover * 0.045;          // reef and kelp hide it
    if (terrain.high) bonus += 1.1;          // high rock aims better
    if (terrain.shallow && tideIndex >= 1) bonus -= 1.6; // flood is coming
  }
  return bonus - danger;
}

function targetValue(mission, enemy, target, forecast) {
  let value = expectedDamage(forecast) * 2.2;
  if (forecast.damage >= target.hp) value += 14;                 // finish it
  value += (1 - target.hp / target.maxHp) * 5;                   // focus the wounded
  if (target.side === "beacon") value += 9;                      // darken the beacon
  if (target.kind === "lanternist") value += 2.5;                // kill the healer
  if (enemy.soaksOnHit && target.soaked === 0) value += 2;       // fresh soak
  if (forecast.counter) value -= expectedDamage(
    { hit: forecast.counter.hit, damage: forecast.counter.damage, crit: 10 }) * 0.7;
  return value;
}

export function planEnemyActivation(mission, units, enemy, tideIndex) {
  const targets = units.filter((u) => u.alive && u.side !== "enemy");
  const reach = movementRange(mission, units, enemy, tideIndex);
  const wantsToll = enemy.boss && enemy.turnsTaken % 3 === 2;
  let best = null;

  for (const tile of reach.values()) {
    const safety = tileSafety(mission, units, enemy, tile, tideIndex);
    const ghost = { ...enemy, x: tile.x, y: tile.y };

    if (wantsToll) {
      const caught = targets.filter((t) => t.side === "player" &&
        manhattan(tile.x, tile.y, t.x, t.y) <= 2);
      if (caught.length >= 2) {
        const score = 16 + caught.length * 7 + safety;
        if (!best || score > best.score) {
          best = { score, moveTo: tile, target: null, toll: true, caught };
        }
      }
    }

    for (const target of targets) {
      if (!canAttackFrom(mission, enemy, tile.x, tile.y, target)) continue;
      const forecast = forecastAttack(mission, units, ghost, target);
      let score = targetValue(mission, enemy, target, forecast) + safety;
      // Ranged creatures keep their distance; brutes line up shoves.
      const dist = manhattan(tile.x, tile.y, target.x, target.y);
      if (enemy.rangeMin >= 2) score += dist * 0.5;
      if (enemy.shovesOnHit) {
        const behindX = target.x + Math.sign(target.x - tile.x);
        const behindY = target.y + Math.sign(target.y - tile.y);
        const behind = terrainAt(mission, behindX, behindY);
        if (!behind || behind.cost === Infinity) score += 5;
      }
      if (!best || score > best.score) best = { score, moveTo: tile, target, toll: false };
    }

    // No strike from here: value closing on the nearest target, preferring
    // the beacon when it is in reach of a short walk.
    if (!best || best.target === null && !best.toll) {
      let nearest = Infinity;
      for (const target of targets) {
        const weight = target.side === "beacon" ? 0.72 : 1;
        nearest = Math.min(nearest, manhattan(tile.x, tile.y, target.x, target.y) * weight);
      }
      const score = -nearest * 1.35 + safety - tile.cost * 0.05;
      if (!best || score > best.score) best = { score, moveTo: tile, target: null, toll: false };
    }
  }
  return best || { moveTo: { x: enemy.x, y: enemy.y, path: [{ x: enemy.x, y: enemy.y }] }, target: null, toll: false };
}

// Tiles from which some warden could strike `tile` — used in AI tests and
// kept beside the planner so the danger model stays in one place.
export function attackersOf(mission, units, tile) {
  return units.filter((u) => u.alive && u.side === "player" &&
    attackTilesFrom(mission, u, u.x, u.y).some((t) => t.x === tile.x && t.y === tile.y));
}
