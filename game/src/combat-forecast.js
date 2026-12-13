// Combat maths with named modifiers: the forecast panel and the battle log
// both read from here, so a miss always explains itself (reef cover, soaked
// aim, high ground, a flank). Dice come from a seeded generator so a mission
// replays identically from the same seed.

import { terrainAt } from "./terrain-and-maps.js";
import { manhattan } from "./pathfinding.js";

export function seededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const CRIT_CHANCE = 10;

// An ally of the attacker standing beside the target opens a flank.
export function hasFlank(units, attacker, target) {
  return units.some((u) =>
    u.alive && u !== attacker && u.side === attacker.side && u.side !== "beacon" &&
    manhattan(u.x, u.y, target.x, target.y) === 1);
}

// Full forecast for attacker striking target from the attacker's tile.
// Returns hit %, damage, crit %, every modifier as a readable line, and the
// counterattack the defender would make if it survives and can reach back.
export function forecastAttack(mission, units, attacker, target, options = {}) {
  const atkTerrain = terrainAt(mission, attacker.x, attacker.y);
  const defTerrain = terrainAt(mission, target.x, target.y);
  const lines = [];
  let hit = options.baseHit ?? attacker.hit;
  let dmg = options.baseDamage ?? attacker.atk;
  lines.push({ label: `${attacker.className} base`, value: `${hit} hit · ${dmg} dmg` });

  if (atkTerrain && atkTerrain.high) {
    hit += 10; dmg += 1;
    lines.push({ label: "High rock", value: "+10 hit · +1 dmg" });
  }
  if (defTerrain && defTerrain.cover > 0) {
    hit -= defTerrain.cover;
    lines.push({ label: `${defTerrain.name} cover`, value: `−${defTerrain.cover} hit` });
  }
  if (defTerrain && defTerrain.guard > 0) {
    dmg -= defTerrain.guard;
    lines.push({ label: `${defTerrain.name} guard`, value: `−${defTerrain.guard} dmg` });
  }
  if (attacker.soaked > 0) {
    hit -= 15;
    lines.push({ label: "Attacker soaked", value: "−15 hit" });
  }
  if (target.lit > 0) {
    hit += 20;
    lines.push({ label: "Target lit by lantern", value: "+20 hit" });
  }
  const flanked = hasFlank(units, attacker, target);
  if (flanked) {
    hit += 15; dmg += 2;
    lines.push({ label: "Flanked by an ally", value: "+15 hit · +2 dmg" });
  }
  hit = Math.max(5, Math.min(100, hit));
  dmg = Math.max(1, dmg);

  let counter = null;
  const distance = manhattan(attacker.x, attacker.y, target.x, target.y);
  const canCounter = !options.noCounter && target.side !== "beacon" &&
    distance >= target.rangeMin && distance <= target.rangeMax;
  if (canCounter) {
    let counterHit = target.hit - 10;
    if (atkTerrain && atkTerrain.cover > 0) counterHit -= atkTerrain.cover;
    if (target.soaked > 0) counterHit -= 15;
    if (attacker.lit > 0) counterHit += 20;
    counter = {
      hit: Math.max(5, Math.min(100, counterHit)),
      damage: Math.max(1, Math.floor(target.atk / 2)),
    };
  }
  return { hit, damage: dmg, crit: CRIT_CHANCE, lines, flanked, counter };
}

// Roll one strike. The reason string names the biggest modifier so the log
// can say "missed — reef cover" instead of leaving the player guessing.
export function rollStrike(random, forecast) {
  const roll = Math.floor(random() * 100);
  const critRoll = Math.floor(random() * 100);
  const hit = roll < forecast.hit;
  const crit = hit && critRoll < forecast.crit;
  const damage = hit ? (crit ? Math.ceil(forecast.damage * 1.5) : forecast.damage) : 0;
  let reason = "";
  if (!hit) {
    const cover = forecast.lines.find((l) => l.label.includes("cover"));
    const soaked = forecast.lines.find((l) => l.label.includes("soaked"));
    if (cover) reason = `${cover.label.toLowerCase()} turned the blow`;
    else if (soaked) reason = "soaked aim went wide";
    else reason = "the fog twisted aside";
  } else if (crit) {
    reason = "critical hit";
  } else if (forecast.flanked) {
    reason = "flank bonus applied";
  }
  return { hit, crit, damage, roll, reason };
}

// Expected damage of a forecast, used by the enemy AI to pick targets.
export function expectedDamage(forecast) {
  const critBonus = 1 + (forecast.crit / 100) * 0.5;
  return (forecast.hit / 100) * forecast.damage * critBonus;
}
