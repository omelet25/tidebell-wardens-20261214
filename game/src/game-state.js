// Tidebell Wardens game state and flow: mission setup, activation order,
// player actions, abilities, enemy turns, the turning tide, and win/lose.
// Rendering lives in render-board.js / render-panels.js; rules maths lives in
// pathfinding.js / combat-forecast.js / enemy-ai.js.

import { MISSIONS, TIDE_PHASES, terrainAt, terrainCharAt, isFlooded } from "./terrain-and-maps.js";
import { WARDEN_CLASSES, WARDEN_ORDER, makeWarden, makeEnemy, makeBeacon } from "./units-and-abilities.js";
import { movementRange, attackTilesFrom, canAttackFrom, threatTiles, unitAt, key, manhattan, stepTile } from "./pathfinding.js";
import { forecastAttack, rollStrike, seededRandom } from "./combat-forecast.js";
import { buildQueue, delayInQueue } from "./turn-order.js";
import { planEnemyActivation } from "./enemy-ai.js";
import { drawBoard, drawMissionPreview } from "./render-board.js";
import { renderHeader, renderQueue, renderUnitCard, renderForecast,
         renderAbilityPreview, renderTerrainInfo, renderLog, renderActionButtons } from "./render-panels.js";
import { attachInput } from "./input-controls.js";
import { sounds, setMuted, isMuted } from "./sound-synth.js";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const state = {
  missionIndex: 0, mission: MISSIONS[0], units: [], queue: [], queueIndex: 0,
  round: 1, tideIndex: 0, random: seededRandom(1), log: [],
  hover: null, cursor: { x: 0, y: 0 }, mode: "play",
  movedFrom: null, acted: false, busy: false, over: null,
  showThreat: false, floaters: [], generation: 0,
  moveTiles: null, attackKeys: null, abilityKeys: null, aoeKeys: null,
  threatKeys: null, path: null,
  stats: { damageDealt: 0, wardensLost: 0, enemiesRouted: 0 },
  completed: new Set(),
};

try {
  const saved = JSON.parse(localStorage.getItem("tidebell-wardens") || "[]");
  if (Array.isArray(saved)) state.completed = new Set(saved);
} catch { /* progress saving is best-effort */ }

const activeUnit = () => state.queue[state.queueIndex] || null;
const playerTurn = () => {
  const a = activeUnit();
  return Boolean(a && a.side === "player" && !state.over && !state.busy);
};

function addLog(text, kind = "") {
  state.log.push({ text, kind });
  if (state.log.length > 60) state.log.shift();
}

function addFloater(x, y, text, color, big = false) {
  state.floaters.push({ x, y, text, color, big, born: performance.now() });
}

function startMission(index) {
  state.generation++;
  state.missionIndex = index;
  state.mission = MISSIONS[index];
  state.units = [];
  for (const [classId, x, y] of state.mission.players) state.units.push(makeWarden(classId, x, y));
  for (const [kind, x, y] of state.mission.enemies) state.units.push(makeEnemy(kind, x, y));
  if (state.mission.beacon) {
    state.units.push(makeBeacon(state.mission.beacon.x, state.mission.beacon.y, state.mission.beacon.hp));
  }
  state.round = 1;
  state.tideIndex = 0;
  state.random = seededRandom(state.mission.seed);
  state.log = [];
  state.over = null;
  state.endReason = null;
  state.busy = false;
  state.mode = "play";
  state.movedFrom = null;
  state.acted = false;
  state.floaters = [];
  state.stats = { damageDealt: 0, wardensLost: 0, enemiesRouted: 0 };
  for (const line of state.mission.intro) addLog(line, "tide");
  state.queue = buildQueue(state.units);
  state.queueIndex = 0;
  document.getElementById("result-overlay").classList.add("hidden");
  document.getElementById("mission-overlay").classList.add("hidden");
  beginActivation();
}

// Recompute the overlay sets the board draws. Called after every state
// change, never per animation frame.
function refreshOverlays() {
  const active = activeUnit();
  state.moveTiles = null;
  state.attackKeys = null;
  state.abilityKeys = null;
  state.aoeKeys = null;
  state.path = null;
  state.threatKeys = state.showThreat
    ? threatTiles(state.mission, state.units, state.tideIndex) : null;

  if (playerTurn() && active) {
    if (!state.movedFrom && state.mode === "play") {
      state.moveTiles = movementRange(state.mission, state.units, active, state.tideIndex);
      if (state.hover) {
        const tile = state.moveTiles.get(key(state.hover.x, state.hover.y));
        if (tile && tile.cost > 0) state.path = tile.path;
      }
    }
    if (!state.acted && state.mode === "play") {
      state.attackKeys = new Set(
        attackTilesFrom(state.mission, active, active.x, active.y).map((t) => key(t.x, t.y)));
    }
    if (state.mode === "ability") {
      state.abilityKeys = abilityTargetKeys(active);
      if (active.ability.id === "surge" && state.hover &&
          state.abilityKeys.has(key(state.hover.x, state.hover.y))) {
        state.aoeKeys = surgeCross(state.hover.x, state.hover.y);
      }
    }
  }
}

function surgeCross(x, y) {
  const cells = new Set([key(x, y)]);
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx, ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < 12 && ny < 9) cells.add(key(nx, ny));
  }
  return cells;
}

function abilityTargetKeys(unit) {
  const keys = new Set();
  const id = unit.ability.id;
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 12; x++) {
      const d = manhattan(unit.x, unit.y, x, y);
      const occupant = unitAt(state.units, x, y);
      if ((id === "shove" || id === "twincut") &&
          d === 1 && occupant && occupant.side === "enemy") keys.add(key(x, y));
      if (id === "reel" && d >= 2 && d <= 3 && occupant && occupant.side === "enemy" &&
          canAttackFrom(state.mission, { ...unit, rangeMin: 2, rangeMax: 3 }, unit.x, unit.y, occupant)) {
        keys.add(key(x, y));
      }
      if (id === "mend" && d <= 3 && occupant && occupant.side === "player") keys.add(key(x, y));
      if (id === "surge" && d >= 2 && d <= 3) keys.add(key(x, y));
    }
  }
  return keys;
}

function refresh() {
  refreshOverlays();
  renderHeader(state);
  renderQueue(state);
  renderLog(state.log);
  renderActionButtons(state);

  const active = activeUnit();
  const hoverUnit = state.hover ? unitAt(state.units, state.hover.x, state.hover.y) : null;
  renderUnitCard(hoverUnit || active,
    playerTurn() && !hoverUnit
      ? (state.movedFrom ? "Moved. Attack, use an ability, or Wait." :
         "Blue tiles: move. Red ring: attack range. Hover an enemy for the forecast.")
      : "");

  if (state.mode === "ability" && active && active.ability) {
    const hovered = state.hover && state.abilityKeys &&
      state.abilityKeys.has(key(state.hover.x, state.hover.y));
    let body = active.ability.desc;
    if (hovered && active.ability.id === "surge") {
      const caught = state.units.filter((u) => u.alive && u.side === "enemy" &&
        state.aoeKeys.has(key(u.x, u.y)));
      body += caught.length
        ? ` This wave catches: ${caught.map((u) => u.name).join(", ")} (6 dmg, Soaked).`
        : " This wave catches no enemy — but the tide still turns.";
    } else if (hovered && hoverUnit) {
      body += ` Target: ${hoverUnit.name} (${hoverUnit.hp}/${hoverUnit.maxHp} HP).`;
    }
    renderAbilityPreview(active, `${active.ability.name} — ${active.name}`, body);
  } else if (playerTurn() && active && hoverUnit && hoverUnit.side === "enemy" &&
             canAttackFrom(state.mission, active, active.x, active.y, hoverUnit)) {
    renderForecast(active, hoverUnit,
      forecastAttack(state.mission, state.units, active, hoverUnit));
  } else if (state.hover) {
    const terrain = terrainAt(state.mission, state.hover.x, state.hover.y);
    const extra = isFlooded(state.mission, state.hover.x, state.hover.y, state.tideIndex)
      ? "Right now: FLOODED at High tide." : "";
    renderTerrainInfo(terrain, extra);
  } else if (active) {
    renderTerrainInfo(terrainAt(state.mission, active.x, active.y));
  }
}

function applyDamage(target, amount, sourceLabel) {
  if (!target.alive || amount <= 0) return;
  target.hp -= amount;
  addFloater(target.x, target.y, `-${amount}`, target.side === "player" ? "#ffb3a0" : "#ffe9a8", amount >= 9);
  if (target.hp <= 0) {
    target.hp = 0;
    target.alive = false;
    // Dead units stay in the queue as skipped slots until the round rebuilds,
    // so queueIndex never shifts under the unit currently acting.
    if (target.side === "player") state.stats.wardensLost++;
    if (target.side === "enemy") state.stats.enemiesRouted++;
    addLog(`${target.name} ${target.side === "beacon" ? "goes dark" : "is down"} (${sourceLabel}).`,
      target.side === "enemy" ? "good" : "foe");
    addFloater(target.x, target.y, "DOWN", "#ffffff", true);
  }
}

function checkMissionEnd() {
  if (state.over) return true;
  const wardens = state.units.filter((u) => u.alive && u.side === "player").length;
  const enemies = state.units.filter((u) => u.alive && u.side === "enemy").length;
  const beacon = state.units.find((u) => u.side === "beacon");
  const boss = state.units.find((u) => u.boss);
  let result = null, reason = "";
  if (beacon && !beacon.alive) { result = "defeat"; reason = "The beacon went dark, and the fog took the harbour."; }
  else if (wardens === 0) { result = "defeat"; reason = "Every warden has fallen. The bell tolls for no one."; }
  else if (state.mission.objective === "boss" && boss && !boss.alive) {
    result = "victory"; reason = "The Drowned Bellkeeper cracks and sinks. The water goes quiet.";
  } else if (enemies === 0) {
    result = "victory";
    reason = state.endReason || "The fog breaks apart over the shallows. The bell rings clear.";
  }
  if (!result) return false;
  state.over = result;
  state.busy = false;
  if (result === "victory") {
    sounds.victory();
    state.completed.add(state.missionIndex);
    try { localStorage.setItem("tidebell-wardens", JSON.stringify([...state.completed])); } catch { /* ignore */ }
  } else sounds.defeat();
  addLog(result === "victory" ? "VICTORY — the harbour holds." : "DEFEAT — the fog closes in.",
    result === "victory" ? "good" : "foe");
  const title = document.getElementById("result-title");
  title.textContent = result === "victory" ? "VICTORY" : "DEFEAT";
  title.className = result === "victory" ? "" : "defeat";
  document.getElementById("result-text").textContent = reason;
  document.getElementById("result-stats").textContent =
    `Rounds: ${state.round} · Damage dealt: ${state.stats.damageDealt} · ` +
    `Fog routed: ${state.stats.enemiesRouted} · Wardens lost: ${state.stats.wardensLost}`;
  document.getElementById("btn-next").style.display =
    result === "victory" && state.missionIndex < MISSIONS.length - 1 ? "" : "none";
  document.getElementById("result-overlay").classList.remove("hidden");
  refresh();
  return true;
}

// One strike plus its counterattack, with log lines naming the modifiers.
function resolveStrike(attacker, target, options = {}) {
  const forecast = forecastAttack(state.mission, state.units, attacker, target, options);
  const roll = rollStrike(state.random, forecast);
  const label = options.label || "attacks";
  if (roll.hit) {
    if (attacker.side === "player") state.stats.damageDealt += roll.damage;
    addLog(`${attacker.name} ${label} ${target.name}: ${roll.damage} damage` +
      `${roll.crit ? " — CRITICAL" : ""}${roll.reason && !roll.crit ? ` (${roll.reason})` : ""}.`,
      attacker.side === "player" ? "good" : "foe");
    applyDamage(target, roll.damage, attacker.name);
    if (roll.crit) sounds.crit(); else sounds.hit();
    if (target.alive && attacker.soaksOnHit) {
      target.soaked = Math.max(target.soaked, 2);
      addLog(`${target.name} is Soaked (move −2, hit −15).`, "foe");
    }
    if (target.alive && attacker.kind === "lanternist") {
      target.lit = Math.max(target.lit, 2);
      addLog(`${target.name} is Lit by the lantern (+20 to be hit).`, "good");
    }
    if (target.alive && attacker.shovesOnHit) pushUnit(target,
      Math.sign(target.x - attacker.x), Math.sign(target.y - attacker.y), attacker.name);
  } else {
    addLog(`${attacker.name} ${label} ${target.name} and misses (${roll.roll} vs ${forecast.hit}% — ${roll.reason}).`,
      attacker.side === "player" ? "foe" : "good");
    addFloater(target.x, target.y, "MISS", "#bfe6f2");
    sounds.miss();
  }
  if (checkMissionEnd()) return;
  if (target.alive && forecast.counter && attacker.alive) {
    const counterForecast = { hit: forecast.counter.hit, damage: forecast.counter.damage,
      crit: 10, lines: [], flanked: false };
    const counterRoll = rollStrike(state.random, counterForecast);
    if (counterRoll.hit) {
      addLog(`${target.name} counterattacks ${attacker.name} for ${counterRoll.damage}.`,
        target.side === "player" ? "good" : "foe");
      applyDamage(attacker, counterRoll.damage, "counterattack");
    } else {
      addLog(`${target.name}'s counterattack misses ${attacker.name}.`, "");
      addFloater(attacker.x, attacker.y, "MISS", "#bfe6f2");
    }
    checkMissionEnd();
  }
}

function pushUnit(unit, dx, dy, sourceLabel) {
  if (dx === 0 && dy === 0) return false;
  const dest = stepTile(state.mission, state.units, unit.x, unit.y, dx, dy, state.tideIndex, unit);
  if (dest) {
    unit.x = dest.x; unit.y = dest.y;
    addLog(`${unit.name} is shoved onto ${terrainAt(state.mission, dest.x, dest.y).name.toLowerCase()}.`, "");
    return true;
  }
  addLog(`${unit.name} slams into what blocks the shove (+3 damage).`, "");
  applyDamage(unit, 3, sourceLabel);
  checkMissionEnd();
  return false;
}

async function animateMove(unit, path, generation) {
  for (const step of path.slice(1)) {
    if (generation !== state.generation) return;
    unit.x = step.x; unit.y = step.y;
    refresh();
    await sleep(105);
  }
}

async function playerMoveTo(tile) {
  const active = activeUnit();
  const dest = state.moveTiles && state.moveTiles.get(key(tile.x, tile.y));
  if (!dest || dest.cost === 0) return;
  state.busy = true;
  state.movedFrom = { x: active.x, y: active.y };
  sounds.move();
  await animateMove(active, dest.path, state.generation);
  state.busy = false;
  state.cursor = { x: active.x, y: active.y };
  refresh();
}

async function playerAttack(target) {
  const active = activeUnit();
  state.busy = true;
  state.acted = true;
  refresh();
  resolveStrike(active, target);
  await sleep(620);
  state.busy = false;
  if (!state.over) endActivation();
  else refresh();
}

async function useAbility(tile) {
  const active = activeUnit();
  const id = active.ability.id;
  const target = unitAt(state.units, tile.x, tile.y);
  state.busy = true;
  state.acted = true;
  state.mode = "play";
  active.cooldown = active.ability.cooldown;

  if (id === "shove" && target) {
    sounds.bell();
    resolveStrike(active, target, { baseDamage: 4, baseHit: 92, noCounter: true, label: "bell-shoves" });
    if (target.alive) pushUnit(target, Math.sign(target.x - active.x),
      Math.sign(target.y - active.y), active.name);
  } else if (id === "twincut" && target) {
    resolveStrike(active, target, { baseDamage: 4, baseHit: 90, noCounter: true, label: "cuts" });
    await sleep(340);
    if (target.alive && active.alive) {
      resolveStrike(active, target, { baseDamage: 4, baseHit: 90, label: "cuts again" });
    }
  } else if (id === "reel" && target) {
    resolveStrike(active, target, { baseDamage: 3, baseHit: 90, noCounter: true, label: "harpoons and reels" });
    if (target.alive) {
      for (let i = 0; i < 2; i++) {
        const dx = Math.sign(active.x - target.x), dy = Math.sign(active.y - target.y);
        const step = Math.abs(active.x - target.x) >= Math.abs(active.y - target.y) && dx !== 0
          ? stepTile(state.mission, state.units, target.x, target.y, dx, 0, state.tideIndex, target)
          : stepTile(state.mission, state.units, target.x, target.y, 0, dy, state.tideIndex, target);
        if (!step) break;
        target.x = step.x; target.y = step.y;
      }
      addLog(`${target.name} is dragged to ${terrainAt(state.mission, target.x, target.y).name.toLowerCase()}.`, "good");
    }
  } else if (id === "mend" && target) {
    const healed = Math.min(11, target.maxHp - target.hp);
    target.hp += healed;
    target.soaked = 0;
    addFloater(target.x, target.y, `+${healed}`, "#8df59a", true);
    addLog(`${active.name} mends ${target.name} for ${healed} HP and washes away the brine.`, "good");
    sounds.heal();
  } else if (id === "surge") {
    sounds.surge();
    const cross = surgeCross(tile.x, tile.y);
    const caught = state.units.filter((u) => u.alive && u.side === "enemy" && cross.has(key(u.x, u.y)));
    addLog(`${active.name} calls a Surge — the wave crashes down!`, "tide");
    for (const enemy of caught) {
      const guard = terrainAt(state.mission, enemy.x, enemy.y).guard || 0;
      state.stats.damageDealt += Math.max(1, 6 - guard);
      applyDamage(enemy, Math.max(1, 6 - guard), "Surge");
      if (enemy.alive) enemy.soaked = Math.max(enemy.soaked, 2);
    }
    if (caught.length) addLog(`Surge soaks ${caught.map((u) => u.name).join(", ")}.`, "good");
    refresh();
    await sleep(420);
    if (!checkMissionEnd()) advanceTide("Surge turns the tide early");
  }
  await sleep(480);
  state.busy = false;
  if (!state.over) endActivation();
  else refresh();
}

function onTile(tile) {
  if (state.over || state.busy) return;
  if (!document.getElementById("mission-overlay").classList.contains("hidden")) return;
  if (!document.getElementById("help-overlay").classList.contains("hidden")) return;
  state.cursor = { ...tile };
  state.hover = { ...tile };
  if (!playerTurn()) { refresh(); return; }
  const active = activeUnit();
  if (state.mode === "ability") {
    if (state.abilityKeys && state.abilityKeys.has(key(tile.x, tile.y))) useAbility(tile);
    else { state.mode = "play"; refresh(); }
    return;
  }
  const occupant = unitAt(state.units, tile.x, tile.y);
  if (occupant && occupant.side === "enemy" && !state.acted &&
      canAttackFrom(state.mission, active, active.x, active.y, occupant)) {
    playerAttack(occupant);
    return;
  }
  if (!state.movedFrom && state.moveTiles && state.moveTiles.has(key(tile.x, tile.y))) {
    playerMoveTo(tile);
    return;
  }
  sounds.select();
  refresh();
}

function advanceTide(cause) {
  state.tideIndex = (state.tideIndex + 1) % TIDE_PHASES.length;
  const tide = TIDE_PHASES[state.tideIndex];
  addLog(`🌊 ${cause}: tide is now ${tide.name}. ${tide.note}.`, "tide");
  if (state.tideIndex === 2) {
    sounds.surge();
    for (const unit of state.units) {
      if (unit.alive && unit.side !== "beacon" &&
          isFlooded(state.mission, unit.x, unit.y, state.tideIndex)) {
        addLog(`The flood catches ${unit.name} in the shallows (3 damage).`,
          unit.side === "player" ? "foe" : "good");
        applyDamage(unit, 3, "the flood");
      }
    }
    checkMissionEnd();
  }
}

function endRound() {
  // Status and cooldowns tick, beacon stone mends, then the tide turns.
  for (const unit of state.units) {
    if (!unit.alive) continue;
    if (unit.soaked > 0) unit.soaked--;
    if (unit.lit > 0) unit.lit--;
    if (unit.cooldown > 0) unit.cooldown--;
    unit.delayed = false;
    if (unit.side === "player" && terrainCharAt(state.mission, unit.x, unit.y) === "B" &&
        unit.hp < unit.maxHp) {
      unit.hp = Math.min(unit.maxHp, unit.hp + 3);
      addLog(`Beacon stone mends ${unit.name} for 3 HP.`, "good");
    }
  }
  if (state.mission.objective === "defend" && state.round >= state.mission.surviveRounds) {
    state.over = null;
    const beacon = state.units.find((u) => u.side === "beacon");
    if (beacon && beacon.alive) {
      addLog(`Six rounds held — dawn breaks over a lit beacon.`, "good");
      state.endReason = "Six rounds held. Dawn breaks over a still-lit beacon and the fog retreats.";
      state.units.forEach((u) => { if (u.side === "enemy") u.alive = false; });
      checkMissionEnd();
      return;
    }
  }
  state.round++;
  advanceTide(`Round ${state.round} begins`);
  if (state.over) return;
  for (const spawn of state.mission.reinforcements || []) {
    if (spawn.round === state.round && !unitAt(state.units, spawn.x, spawn.y)) {
      const enemy = makeEnemy(spawn.kind, spawn.x, spawn.y);
      state.units.push(enemy);
      addLog(`More fog pours in: a ${enemy.name} at the east edge!`, "foe");
    }
  }
  state.queue = buildQueue(state.units);
  state.queueIndex = 0;
  beginActivation();
}

function endActivation() {
  const active = activeUnit();
  if (active) active.turnsTaken++;
  state.queueIndex++;
  while (state.queueIndex < state.queue.length && !state.queue[state.queueIndex].alive) {
    state.queueIndex++;
  }
  if (state.queueIndex >= state.queue.length) endRound();
  else beginActivation();
}

function beginActivation() {
  while (state.queueIndex < state.queue.length && !state.queue[state.queueIndex].alive) {
    state.queueIndex++;
  }
  if (state.queueIndex >= state.queue.length) { endRound(); return; }
  const active = activeUnit();
  state.mode = "play";
  state.movedFrom = null;
  state.acted = false;
  if (active) state.cursor = { x: active.x, y: active.y };
  refresh();
  if (active && active.side === "enemy" && !state.over) {
    runEnemyActivation(active, state.generation);
  }
}

async function runEnemyActivation(enemy, generation) {
  state.busy = true;
  refresh();
  await sleep(430);
  if (generation !== state.generation || state.over) return;
  const plan = planEnemyActivation(state.mission, state.units, enemy, state.tideIndex);
  if (plan.moveTo && (plan.moveTo.x !== enemy.x || plan.moveTo.y !== enemy.y)) {
    await animateMove(enemy, plan.moveTo.path, generation);
    if (generation !== state.generation || state.over) return;
  }
  if (plan.toll) {
    sounds.toll();
    addLog(`🔔 The Drowned Bellkeeper tolls! The shallows shake.`, "foe");
    addFloater(enemy.x, enemy.y, "TOLL!", "#ffd968", true);
    for (const target of plan.caught) {
      if (!target.alive) continue;
      applyDamage(target, 4, "the bell toll");
      if (target.alive) target.soaked = Math.max(target.soaked, 2);
    }
    refresh();
    await sleep(650);
  } else if (plan.target && plan.target.alive &&
             canAttackFrom(state.mission, enemy, enemy.x, enemy.y, plan.target)) {
    resolveStrike(enemy, plan.target);
    refresh();
    await sleep(620);
  } else {
    addLog(`${enemy.name} drifts closer through the fog.`, "");
    refresh();
    await sleep(300);
  }
  if (generation !== state.generation) return;
  state.busy = false;
  if (!state.over) endActivation();
  else refresh();
}

function onCommand(command) {
  const active = activeUnit();
  if (command === "sound") {
    setMuted(!isMuted());
    document.getElementById("btn-sound").textContent = isMuted() ? "Sound: Off" : "Sound: On";
    return;
  }
  if (command === "help") { document.getElementById("help-overlay").classList.remove("hidden"); return; }
  if (command === "help-close") { document.getElementById("help-overlay").classList.add("hidden"); return; }
  if (command === "missions") { buildMissionSelect(); return; }
  if (command === "restart" || command === "retry") { startMission(state.missionIndex); return; }
  if (command === "next") { startMission(Math.min(MISSIONS.length - 1, state.missionIndex + 1)); return; }
  if (command === "threat") { state.showThreat = !state.showThreat; sounds.select(); refresh(); return; }
  if (command === "confirm-cursor") { onTile({ ...state.cursor }); return; }
  if (!playerTurn() || !active) return;
  if (command === "cancel") {
    if (state.mode === "ability") state.mode = "play";
    refresh();
  } else if (command === "ability" && active.ability && active.cooldown === 0 && !state.acted) {
    state.mode = state.mode === "ability" ? "play" : "ability";
    sounds.select();
    refresh();
  } else if (command === "undo" && state.movedFrom && !state.acted) {
    active.x = state.movedFrom.x; active.y = state.movedFrom.y;
    state.movedFrom = null;
    state.cursor = { x: active.x, y: active.y };
    sounds.select();
    refresh();
  } else if (command === "delay" && !state.movedFrom && !state.acted && !active.delayed) {
    if (delayInQueue(state.queue, state.queueIndex) >= 0) {
      addLog(`${active.name} delays, watching the tide and the queue.`, "");
      sounds.select();
      beginActivation();
    }
  } else if (command === "wait") {
    addLog(`${active.name} holds position and ends the turn.`, "");
    sounds.select();
    endActivation();
  }
}

function buildMissionSelect() {
  const cards = document.getElementById("mission-cards");
  cards.innerHTML = "";
  MISSIONS.forEach((mission, i) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "mission-card";
    card.innerHTML =
      `<canvas width="360" height="270"></canvas>` +
      `<div class="mission-num">MISSION ${i + 1} OF ${MISSIONS.length}</div>` +
      `<div class="mission-title">${mission.title}</div>` +
      `<div class="mission-goal">🎯 ${mission.goalText}</div>` +
      `<div class="mission-desc">${mission.desc}</div>` +
      `<div class="mission-badge">${state.completed.has(i) ? "✓ Completed — play again" : ""}</div>`;
    card.addEventListener("click", () => startMission(i));
    cards.appendChild(card);
    drawMissionPreview(card.querySelector("canvas"), mission);
  });
  const roster = document.getElementById("roster-strip");
  roster.innerHTML = "";
  for (const classId of WARDEN_ORDER) {
    const c = WARDEN_CLASSES[classId];
    const card = document.createElement("div");
    card.className = "roster-card";
    card.innerHTML = `<div class="roster-icon">${c.icon}</div>` +
      `<div class="roster-name">${c.name}</div>` +
      `<div class="roster-role">${c.role}<br><b>${c.ability.name}</b></div>`;
    roster.appendChild(card);
  }
  document.getElementById("mission-overlay").classList.remove("hidden");
}

attachInput(canvas, {
  onHover(tile) {
    state.hover = tile;
    if (tile) state.cursor = { ...tile };
    refresh();
  },
  onTile,
  onCursorMove(dx, dy) {
    state.cursor = {
      x: Math.max(0, Math.min(11, state.cursor.x + dx)),
      y: Math.max(0, Math.min(8, state.cursor.y + dy)),
    };
    state.hover = { ...state.cursor };
    refresh();
  },
  onCommand,
});

function frame(time) {
  state.floaters = state.floaters.filter((f) => time - f.born < 1150);
  drawBoard(ctx, {
    mission: state.mission, units: state.units, tideIndex: state.tideIndex,
    moveTiles: state.moveTiles, attackKeys: state.attackKeys,
    threatKeys: state.threatKeys, abilityKeys: state.abilityKeys,
    aoeKeys: state.aoeKeys, path: state.path,
    hover: state.hover, cursor: state.cursor,
    activeId: activeUnit() ? activeUnit().id : null,
    floaters: state.floaters, time,
  });
  requestAnimationFrame(frame);
}

// Read-only snapshot for automated play-testing and accessibility tooling.
window.TidebellWardens = {
  snapshot() {
    const active = activeUnit();
    return {
      missionIndex: state.missionIndex, round: state.round,
      tide: TIDE_PHASES[state.tideIndex].name, over: state.over,
      busy: state.busy, mode: state.mode,
      active: active ? { name: active.name, kind: active.kind, side: active.side, x: active.x, y: active.y } : null,
      queue: state.queue.filter((u) => u.alive).map((u) => u.name),
      moveTiles: state.moveTiles ? [...state.moveTiles.values()].map((t) => [t.x, t.y]) : [],
      attackable: active && active.side === "player"
        ? state.units.filter((u) => u.alive && u.side === "enemy" &&
            canAttackFrom(state.mission, active, active.x, active.y, u))
            .map((u) => ({ name: u.name, kind: u.kind, x: u.x, y: u.y, hp: u.hp }))
        : [],
      units: state.units.map((u) => ({ name: u.name, kind: u.kind, side: u.side,
        x: u.x, y: u.y, hp: u.hp, maxHp: u.maxHp, alive: u.alive, cooldown: u.cooldown })),
      log: state.log.slice(-7).map((e) => e.text),
    };
  },
};

startMission(0);
requestAnimationFrame(frame);
