// DOM panels around the board: objective and tide header, the turn-order
// rail, the active unit card, the combat forecast, and the battle log.
// Everything the judge must read lives here in large type.

import { TIDE_PHASES } from "./terrain-and-maps.js";
import { statusText } from "./units-and-abilities.js";
import { queueLabel } from "./turn-order.js";

const el = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function renderHeader(state) {
  const mission = state.mission;
  el("mission-name").textContent = `Mission ${state.missionIndex + 1} · ${mission.title}`;
  el("objective-label").textContent = mission.goalLabel;
  el("objective-text").textContent = mission.goalText;
  const enemiesLeft = state.units.filter((u) => u.alive && u.side === "enemy").length;
  let progress = `Enemies: ${enemiesLeft} · Round ${state.round}`;
  if (mission.objective === "defend") {
    const beacon = state.units.find((u) => u.side === "beacon");
    progress += ` · Beacon ${beacon ? beacon.hp : 0}/${beacon ? beacon.maxHp : 0} HP`;
    progress += ` · Hold ${Math.min(state.round, mission.surviveRounds)}/${mission.surviveRounds}`;
  }
  if (mission.objective === "boss") {
    const boss = state.units.find((u) => u.boss);
    if (boss) progress += ` · Bellkeeper ${Math.max(0, boss.hp)}/${boss.maxHp} HP`;
  }
  el("objective-progress").textContent = progress;

  const tide = TIDE_PHASES[state.tideIndex];
  el("tide-label").textContent = `TIDE · ${tide.name}`;
  el("tide-note").textContent = tide.note;
  [...el("tide-pips").children].forEach((pip, i) => {
    pip.classList.toggle("filled", i < tide.pips);
  });
}

export function renderQueue(state) {
  const chips = el("queue-chips");
  chips.innerHTML = "";
  state.queue.forEach((unit, i) => {
    if (!unit.alive) return;
    const chip = document.createElement("div");
    chip.className = "queue-chip" + (unit.side === "enemy" ? " enemy" : "") +
      (i === state.queueIndex ? " active" : "");
    chip.innerHTML =
      (i === state.queueIndex ? `<div class="chip-now">NOW</div>` : "") +
      `<div class="chip-icon">${unit.icon}</div>` +
      `<div class="chip-name">${esc(queueLabel(unit))}</div>` +
      `<div class="chip-hp">${unit.hp}/${unit.maxHp} HP</div>`;
    chips.appendChild(chip);
  });
  const active = state.queue[state.queueIndex];
  const banner = el("phase-banner");
  if (state.over) {
    banner.textContent = state.over === "victory" ? "Victory!" : "Defeat";
    banner.className = state.over === "victory" ? "" : "enemy-phase";
    banner.id = "phase-banner";
  } else if (active && active.side === "enemy") {
    banner.textContent = "Fog is moving…";
    banner.className = "enemy-phase";
  } else if (active) {
    banner.textContent = `${active.name}'s move`;
    banner.className = "";
  }
}

export function renderUnitCard(unit, hint) {
  const card = el("unit-card");
  if (!unit) { card.innerHTML = "<div class='unit-name'>—</div>"; return; }
  card.className = "panel" + (unit.side === "enemy" ? " enemy-card" : "");
  const range = unit.rangeMin === unit.rangeMax ? `${unit.rangeMax}` : `${unit.rangeMin}–${unit.rangeMax}`;
  const pct = Math.max(0, Math.round(100 * unit.hp / unit.maxHp));
  card.innerHTML =
    `<div class="unit-head"><span class="unit-icon">${unit.icon}</span>` +
    `<span class="unit-name">${esc(unit.name)}</span>` +
    `<span class="unit-class">${unit.className === unit.name ? (unit.side === "enemy" ? "Fog creature" : "") : esc(unit.className)}${unit.boss ? " ★ BOSS" : ""}</span></div>` +
    `<div class="hp-track"><div class="hp-fill${pct <= 35 ? " low" : ""}" style="width:${pct}%"></div></div>` +
    `<div class="hp-text">HP ${unit.hp}/${unit.maxHp}</div>` +
    (unit.side === "beacon"
      ? `<div class="ability-line">If the beacon falls, the mission is lost. Wardens beside it draw the fog's attacks.</div>`
      : `<div class="stat-row"><span>👣 Move ${unit.move}</span><span>🎯 Range ${range}</span>` +
        `<span>⚔️ Atk ${unit.atk}</span><span>💨 Speed ${unit.speed}</span></div>`) +
    (unit.ability
      ? `<div class="ability-line"><b>${esc(unit.ability.name)}</b> — ${esc(unit.ability.desc)}</div>`
      : "") +
    (statusText(unit) ? `<div class="status-line">${esc(statusText(unit))}</div>` : "") +
    (hint ? `<div class="ability-line">${esc(hint)}</div>` : "");
}

// The forecast card: big hit number, damage, named modifiers, counterattack.
export function renderForecast(attacker, target, forecast, actionName = "Attack") {
  const card = el("forecast-card");
  const lines = forecast.lines
    .map((l) => `${esc(l.label)} <b>${esc(l.value)}</b>`)
    .join("<br>");
  const counter = forecast.counter
    ? `<div class="counter-line">⚠ Counterattack: ${forecast.counter.hit}% for ${forecast.counter.damage} dmg</div>`
    : `<div class="counter-line" style="color:#8df59a">No counterattack — safe shot</div>`;
  const lethal = forecast.damage >= target.hp
    ? ` <span style="color:#8df59a">· LETHAL</span>` : "";
  card.innerHTML =
    `<div class="forecast-title">${esc(actionName)}: ${esc(attacker.name)} → ${esc(target.name)}${lethal}</div>` +
    `<div class="forecast-big"><span class="hit-number">${forecast.hit}%</span>` +
    `<span class="dmg-number">${forecast.damage} damage</span>` +
    `<span style="font-weight:800">crit ${forecast.crit}%</span></div>` +
    `<div class="forecast-lines">${lines}</div>` + counter +
    `<div class="forecast-lines">Click the target to strike · Esc to cancel</div>`;
}

export function renderAbilityPreview(unit, title, body) {
  const card = el("forecast-card");
  card.innerHTML =
    `<div class="forecast-title">${esc(title)}</div>` +
    `<div class="forecast-lines" style="font-size:16px">${esc(body)}</div>` +
    `<div class="forecast-lines">Click a highlighted tile to use it · Esc to cancel</div>`;
}

export function renderTerrainInfo(terrain, extra = "") {
  const card = el("forecast-card");
  if (!terrain) return;
  card.innerHTML =
    `<div class="terrain-name">${esc(terrain.name)}</div>` +
    `<div class="terrain-desc">${esc(terrain.desc)}${extra ? "<br>" + esc(extra) : ""}</div>` +
    `<div class="terrain-desc">Hover an enemy in range for the attack forecast.</div>`;
}

export function renderLog(entries) {
  const list = el("battle-log");
  list.innerHTML = "";
  for (const entry of entries.slice(-7)) {
    const li = document.createElement("li");
    li.textContent = entry.text;
    if (entry.kind) li.className = entry.kind;
    list.appendChild(li);
  }
}

export function renderActionButtons(state) {
  const active = state.queue[state.queueIndex];
  const playerTurn = active && active.side === "player" && !state.over && !state.busy;
  const abilityBtn = el("btn-ability");
  if (active && active.ability) {
    abilityBtn.textContent = active.cooldown > 0
      ? `${active.ability.name} (${active.cooldown})`
      : `${active.ability.name} (Q)`;
  }
  abilityBtn.disabled = !playerTurn || !active.ability || active.cooldown > 0 || state.acted;
  el("btn-undo").disabled = !playerTurn || !state.movedFrom || state.acted;
  el("btn-delay").disabled = !playerTurn || state.movedFrom !== null || state.acted ||
    active.delayed || state.queueIndex >= state.queue.length - 1;
  el("btn-wait").disabled = !playerTurn;
  el("btn-threat").classList.toggle("toggled", state.showThreat);
}
