// Board rendering: patterned terrain (shape as well as colour, so tiles read
// in greyscale), translucent move/attack/threat overlays that never hide the
// board, and a distinct drawn silhouette for every class and creature.

import { BOARD_W, BOARD_H, terrainCharAt } from "./terrain-and-maps.js";
import { key } from "./pathfinding.js";

export const TILE = 68;

function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function drawTerrainTile(ctx, mission, x, y, tideIndex) {
  const p = mission.palette;
  const ch = terrainCharAt(mission, x, y);
  const px = x * TILE, py = y * TILE;
  const flooded = ch === "~" && tideIndex === 2;

  if (ch === "#" || flooded) ctx.fillStyle = p.deep;
  else if (ch === "~") ctx.fillStyle = p.shallow;
  else if (ch === "k") ctx.fillStyle = "#3d8a68";
  else if (ch === "^") ctx.fillStyle = p.rock;
  else if (ch === "r") ctx.fillStyle = "#b7a58c";
  else ctx.fillStyle = (x + y) % 2 === 0 ? p.plank : p.plankDark;
  ctx.fillRect(px, py, TILE, TILE);

  ctx.save();
  ctx.beginPath(); ctx.rect(px, py, TILE, TILE); ctx.clip();
  if (ch === "." || ch === "B") {
    ctx.strokeStyle = "rgba(90,60,25,0.35)"; ctx.lineWidth = 2;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(px, py + i * TILE / 3); ctx.lineTo(px + TILE, py + i * TILE / 3); ctx.stroke();
    }
    ctx.fillStyle = "rgba(90,60,25,0.5)";
    ctx.beginPath(); ctx.arc(px + 8 + hash2(x, y) * 50, py + 10 + hash2(y, x) * 46, 2.4, 0, 7); ctx.fill();
  } else if (ch === "~" || ch === "#") {
    ctx.strokeStyle = ch === "#" || flooded ? "rgba(190,235,255,0.75)" : "rgba(255,255,255,0.85)";
    ctx.lineWidth = 3; ctx.lineCap = "round";
    for (let row = 0; row < 3; row++) {
      const wy = py + 14 + row * 20;
      const off = (hash2(x + row, y) * 14) - 7;
      ctx.beginPath();
      ctx.moveTo(px + 8 + off, wy);
      ctx.quadraticCurveTo(px + 22 + off, wy - 7, px + 36 + off, wy);
      ctx.quadraticCurveTo(px + 48 + off, wy + 7, px + 60 + off, wy);
      ctx.stroke();
    }
    if (flooded) {
      ctx.fillStyle = "rgba(255,90,70,0.9)";
      ctx.font = "900 15px Arial"; ctx.textAlign = "center";
      ctx.fillText("FLOODED", px + TILE / 2, py + TILE - 6);
    }
  } else if (ch === "r") {
    // Coral reef: clustered pink-orange bumps, unlike the grey high rock.
    for (let i = 0; i < 6; i++) {
      const rx = px + 11 + hash2(x * 6 + i, y) * 46;
      const ry = py + 14 + hash2(x, y * 6 + i) * 42;
      const s = 6 + hash2(i, x + y) * 7;
      ctx.fillStyle = i % 2 ? "#e87a6d" : "#f2a65a";
      ctx.strokeStyle = "rgba(110,45,35,0.7)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(rx, ry, s, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,240,220,0.85)";
      ctx.beginPath(); ctx.arc(rx - s * 0.3, ry - s * 0.3, s * 0.32, 0, 7); ctx.fill();
    }
  } else if (ch === "k") {
    ctx.strokeStyle = "#175c3d"; ctx.lineWidth = 5; ctx.lineCap = "round";
    for (let i = 0; i < 5; i++) {
      const kx = px + 9 + i * 13 + hash2(x + i, y) * 5;
      ctx.beginPath();
      ctx.moveTo(kx, py + TILE - 4);
      ctx.quadraticCurveTo(kx - 8, py + TILE * 0.55, kx + 4, py + 12 + hash2(i, y) * 12);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(160,255,200,0.55)"; ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const kx = px + 12 + i * 13;
      ctx.beginPath(); ctx.moveTo(kx, py + TILE - 6);
      ctx.quadraticCurveTo(kx - 6, py + TILE * 0.6, kx + 5, py + 18); ctx.stroke();
    }
  } else if (ch === "^") {
    ctx.fillStyle = "#c3ccd2"; ctx.strokeStyle = "rgba(50,60,70,0.7)"; ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + TILE - 8); ctx.lineTo(px + 20, py + 22);
    ctx.lineTo(px + 34, py + 8); ctx.lineTo(px + 50, py + 20);
    ctx.lineTo(px + TILE - 6, py + TILE - 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(px + 27, py + 15); ctx.lineTo(px + 34, py + 8); ctx.lineTo(px + 42, py + 15);
    ctx.lineTo(px + 37, py + 20); ctx.lineTo(px + 32, py + 17); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#31424e"; ctx.font = "900 16px Arial"; ctx.textAlign = "center";
    ctx.fillText("▲ HIGH", px + TILE / 2, py + TILE - 10);
  }
  if (ch === "B") {
    ctx.strokeStyle = "#ffd968"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 25, 0, 7); ctx.stroke();
    ctx.strokeStyle = "rgba(255,217,104,0.55)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 31, 0, 7); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(10,35,50,0.45)"; ctx.lineWidth = 1.5;
  ctx.strokeRect(px + 0.75, py + 0.75, TILE - 1.5, TILE - 1.5);
}

// One drawn figure per kind. Wardens stand upright with class gear; fog
// creatures hunch, bulge or float. (cx, cy) is the tile centre, s ~ TILE.
export function drawUnitFigure(ctx, unit, cx, cy, s, time = 0) {
  const u = s / 68;
  const bob = Math.sin(time / 420 + unit.id * 1.7) * 2 * u;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(u, u);
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  const body = unit.color, dark = unit.dark;
  const outline = "rgba(8,24,36,0.85)";

  // ground shadow + team ring: teal disc for wardens, crimson for fog
  ctx.fillStyle = "rgba(5,20,30,0.35)";
  ctx.beginPath(); ctx.ellipse(0, 26, 21, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = unit.side === "player" ? "#19e0c8" : unit.side === "beacon" ? "#ffd968" : "#ff5040";
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(0, 25, 23, 8.5, 0, 0, 7); ctx.stroke();

  const shape = (fill, points) => {
    ctx.fillStyle = fill; ctx.strokeStyle = outline; ctx.lineWidth = 2.4;
    ctx.beginPath();
    points.forEach(([px, py], i) => i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py));
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  const circle = (fill, x, y, r) => {
    ctx.fillStyle = fill; ctx.strokeStyle = outline; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
  };
  const limb = (color, width, x1, y1, x2, y2) => {
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };

  if (unit.kind === "bellwarden") {
    shape(dark, [[-13, 24], [-11, -4], [11, -4], [13, 24]]);            // armoured skirt
    shape(body, [[-17, 12], [-15, -16], [0, -21], [15, -16], [17, 12], [0, 19]]); // great shield
    ctx.fillStyle = "#fff3cf"; ctx.beginPath(); ctx.arc(0, -2, 7.5, 0, 7); ctx.fill();
    ctx.strokeStyle = outline; ctx.lineWidth = 2; ctx.stroke();
    shape("#ffe9a8", [[-9, -19], [9, -19], [6, -31], [-6, -31]]);       // bell helm
    circle("#8a6414", 0, -33, 3.4);
    limb(dark, 6, 15, -8, 25, 6);                                       // mace arm
    circle("#5c6a72", 27, 9, 6);
  } else if (unit.kind === "harpooner") {
    shape(body, [[-9, 24], [-7, -8], [7, -8], [10, 24]]);               // coat
    circle("#f2c49b", 0, -16, 8.5);                                     // head
    shape(dark, [[-12, -21], [12, -21], [7, -30], [-7, -30]]);          // wide hat
    limb("#7a5230", 4.5, -20, 16, 24, -26);                              // long harpoon
    shape("#dfe9ee", [[24, -26], [15, -24], [21, -16]]);                // harpoon head
    limb(dark, 5.5, 6, -4, 15, -14);
    ctx.strokeStyle = "#e8f6ff"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(21, -18); ctx.quadraticCurveTo(28, 2, 16, 18); ctx.stroke(); // rope
  } else if (unit.kind === "lanternist") {
    shape(body, [[-15, 25], [-6, -12], [6, -12], [15, 25]]);            // robe
    shape(dark, [[-6, -12], [6, -12], [4, 8], [-4, 8]]);                // sash
    circle("#f2c49b", 0, -19, 8);
    shape("#c96a1d", [[-9, -23], [9, -23], [0, -35]]);                  // pointed hood
    limb(dark, 4, 8, -8, 22, -16);                                       // lantern pole
    const glow = ctx.createRadialGradient(25, -6, 2, 25, -6, 20);
    glow.addColorStop(0, "rgba(255,220,120,0.95)");
    glow.addColorStop(1, "rgba(255,190,60,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(25, -6, 20, 0, 7); ctx.fill();
    shape("#ffd968", [[19, -14], [31, -14], [29, 2], [21, 2]]);         // lantern
    circle("#fff7d6", 25, -6, 4);
  } else if (unit.kind === "tidecaller") {
    shape(body, [[-12, 25], [-8, -10], [8, -10], [13, 25], [5, 18], [0, 25], [-6, 18]]); // wave hem
    circle("#c98d64", 0, -17, 8.5);
    ctx.strokeStyle = "#14705c"; ctx.lineWidth = 6;                      // crest hair
    ctx.beginPath(); ctx.moveTo(-9, -22);
    ctx.quadraticCurveTo(-4, -36, 4, -30); ctx.quadraticCurveTo(10, -38, 12, -24); ctx.stroke();
    limb("#5c4630", 4.5, 17, 24, 21, -24);                               // staff
    circle("#8fe3ff", 22, -28, 7);                                       // tide orb
    ctx.strokeStyle = "rgba(143,227,255,0.8)"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(22, -28, 11, 0.4, 4.6); ctx.stroke();
    limb(dark, 5.5, -7, -4, -17, 6);
  } else if (unit.kind === "skimmer") {
    shape(body, [[-7, 24], [-5, -9], [6, -9], [9, 24], [2, 12], [-2, 24]]); // lean suit
    circle("#f2c49b", 1, -17, 8);
    ctx.strokeStyle = "#e04c3a"; ctx.lineWidth = 6;                      // scarf
    ctx.beginPath(); ctx.moveTo(-3, -12); ctx.quadraticCurveTo(-20, -8, -26, 4); ctx.stroke();
    limb("#dfe9ee", 4, 7, -4, 26, -14);                                  // twin blades
    limb("#dfe9ee", 4, -6, -2, -24, 8);
    limb(dark, 5, 6, -5, 14, -9);
    limb(dark, 5, -5, -3, -13, 3);
  } else if (unit.kind === "husk") {
    shape("#46545e", [[-14, 24], [-16, -2], [-6, -18], [9, -15], [15, 2], [13, 24], [4, 15], [-3, 24]]); // hunched shroud
    shape("#5c6e78", [[-10, 20], [-8, -6], [0, -12], [8, -6], [10, 20], [3, 12], [-3, 20]]);
    circle("#aebfc6", 1, -14, 7.5);
    ctx.fillStyle = "#ff5040";
    ctx.beginPath(); ctx.arc(-2, -15, 2.2, 0, 7); ctx.arc(5, -15, 2.2, 0, 7); ctx.fill();
    ctx.strokeStyle = "#2c383f"; ctx.lineWidth = 2.2;                     // jagged mouth
    ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(-1, -5); ctx.lineTo(2, -8); ctx.lineTo(5, -5); ctx.stroke();
    limb(dark, 6, -13, 0, -25, 14); limb(dark, 6, 13, 0, 25, 12);        // claw arms
    ctx.strokeStyle = "#eef6f8"; ctx.lineWidth = 2.6;
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(sx * 25, 12 + i * 3);
      ctx.lineTo(sx * (31 + i * 2), 18 + i * 4); ctx.stroke();
    }
  } else if (unit.kind === "spitter") {
    shape(body, [[-16, 24], [-19, 2], [-10, -14], [10, -14], [19, 2], [16, 24]]); // bulbous
    circle("#cdea9e", 0, -8, 11);                                        // brine sac
    ctx.fillStyle = "rgba(90,160,60,0.75)";
    ctx.beginPath(); ctx.arc(-4, -4, 4, 0, 7); ctx.arc(5, -12, 3.2, 0, 7); ctx.fill();
    shape(dark, [[-6, -24], [6, -24], [3, -33], [-3, -33]]);            // spout
    ctx.fillStyle = "#ff5040";
    ctx.beginPath(); ctx.arc(-6, -18, 2.4, 0, 7); ctx.arc(6, -18, 2.4, 0, 7); ctx.fill();
    limb(dark, 6, -16, 10, -26, 20); limb(dark, 6, 16, 10, 26, 20);
  } else if (unit.kind === "wraith") {
    ctx.globalAlpha = 0.92;
    shape(body, [[-13, 18], [-15, -12], [-6, -26], [7, -26], [15, -10], [12, 18],
                 [6, 8], [0, 20], [-6, 8]]);                             // tattered float
    ctx.globalAlpha = 1;
    circle("#eefcfa", 0, -16, 8.5);
    ctx.fillStyle = "#123a4e";
    ctx.beginPath(); ctx.ellipse(-3.4, -17, 2.1, 3.4, 0, 0, 7);
    ctx.ellipse(3.4, -17, 2.1, 3.4, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = dark; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-12, -4); ctx.quadraticCurveTo(-24, 2, -27, 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(12, -4); ctx.quadraticCurveTo(24, 2, 27, 14); ctx.stroke();
  } else if (unit.kind === "brute") {
    shape(body, [[-19, 25], [-21, -8], [-12, -20], [12, -20], [21, -8], [19, 25]]); // huge shoulders
    shape(dark, [[-21, -8], [21, -8], [17, 8], [-17, 8]]);               // chest plate
    circle("#e8b08a", 0, -24, 8);
    shape("#5c6a72", [[-10, -28], [10, -28], [6, -37], [-6, -37]]);      // anchor helm
    limb(dark, 9, -19, 2, -29, 18); limb(dark, 9, 19, 2, 29, 18);        // anchor arms
    ctx.strokeStyle = "#3d4a52"; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(29, 20, 8, 0.2, 3.4); ctx.stroke();
    ctx.beginPath(); ctx.arc(-29, 20, 8, -0.3, 2.9); ctx.stroke();
  } else if (unit.kind === "bellkeeper") {
    shape(body, [[-24, 26], [-20, -14], [-9, -30], [9, -30], [20, -14], [24, 26]]); // giant bell body
    ctx.strokeStyle = dark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-22, 8); ctx.quadraticCurveTo(0, 18, 22, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-19, -10); ctx.quadraticCurveTo(0, -2, 19, -10); ctx.stroke();
    circle("#3a2f14", 0, -38, 6);                                        // crown loop
    ctx.strokeStyle = "#3a2f14"; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, -40, 9, 3.4, 6.1); ctx.stroke();
    ctx.fillStyle = "#ff5040";
    ctx.beginPath(); ctx.arc(-7, -18, 3, 0, 7); ctx.arc(7, -18, 3, 0, 7); ctx.fill();
    ctx.strokeStyle = "#3a2f14"; ctx.lineWidth = 3.4;                    // cracked mouth
    ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-3, 7); ctx.lineTo(3, 1); ctx.lineTo(10, 7); ctx.stroke();
    limb(dark, 8, -21, -2, -32, 14); limb(dark, 8, 21, -2, 32, 14);
    circle("#8a6414", 0, 24, 6);                                         // clapper
  } else if (unit.kind === "beacon") {
    shape("#7d8a92", [[-13, 25], [-9, -8], [9, -8], [13, 25]]);          // stone tower
    shape(dark, [[-12, -8], [12, -8], [8, -18], [-8, -18]]);
    const glow = ctx.createRadialGradient(0, -26, 2, 0, -26, 30);
    glow.addColorStop(0, "rgba(255,230,140,1)");
    glow.addColorStop(1, "rgba(255,190,60,0)");
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -26, 30, 0, 7); ctx.fill();
    circle("#fff3b0", 0, -26, 9);
    ctx.strokeStyle = "rgba(255,217,104,0.85)"; ctx.lineWidth = 3;
    for (const a of [0.5, 2.2, 3.8, 5.5]) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, -26 + Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * 24, -26 + Math.sin(a) * 24);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function overlayTile(ctx, x, y, fill, stroke) {
  ctx.fillStyle = fill;
  ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
  ctx.strokeStyle = stroke; ctx.lineWidth = 3;
  ctx.strokeRect(x * TILE + 2.5, y * TILE + 2.5, TILE - 5, TILE - 5);
}

function hatchTile(ctx, x, y, color) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x * TILE + 3, y * TILE + 3, TILE - 6, TILE - 6); ctx.clip();
  ctx.strokeStyle = color; ctx.lineWidth = 4;
  for (let i = -2; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x * TILE + i * 18, y * TILE + TILE);
    ctx.lineTo(x * TILE + i * 18 + TILE, y * TILE);
    ctx.stroke();
  }
  ctx.restore();
}

// view: { mission, units, tideIndex, moveTiles, attackKeys, threatKeys,
//         abilityKeys, aoeKeys, path, hover, cursor, activeId, floaters, time }
export function drawBoard(ctx, view) {
  const { mission, units, tideIndex } = view;
  ctx.clearRect(0, 0, BOARD_W * TILE, BOARD_H * TILE);
  for (let y = 0; y < BOARD_H; y++)
    for (let x = 0; x < BOARD_W; x++) drawTerrainTile(ctx, mission, x, y, tideIndex);

  if (view.threatKeys) {
    for (const k of view.threatKeys) {
      const [x, y] = k.split(",").map(Number);
      ctx.fillStyle = "rgba(170,80,255,0.10)";
      ctx.fillRect(x * TILE + 2, y * TILE + 2, TILE - 4, TILE - 4);
      hatchTile(ctx, x, y, "rgba(190,100,255,0.16)");
    }
  }
  if (view.moveTiles) {
    for (const tile of view.moveTiles.values()) {
      if (tile.cost === 0) continue;
      overlayTile(ctx, tile.x, tile.y, "rgba(30,130,255,0.46)", "rgba(210,240,255,0.98)");
    }
  }
  if (view.attackKeys) {
    for (const k of view.attackKeys) {
      const [x, y] = k.split(",").map(Number);
      overlayTile(ctx, x, y, "rgba(255,60,45,0.30)", "rgba(255,110,90,0.95)");
      hatchTile(ctx, x, y, "rgba(255,80,60,0.30)");
    }
  }
  if (view.abilityKeys) {
    for (const k of view.abilityKeys) {
      const [x, y] = k.split(",").map(Number);
      overlayTile(ctx, x, y, "rgba(255,200,60,0.34)", "rgba(255,230,150,0.98)");
    }
  }
  if (view.aoeKeys) {
    for (const k of view.aoeKeys) {
      const [x, y] = k.split(",").map(Number);
      overlayTile(ctx, x, y, "rgba(80,220,255,0.45)", "#bdf3ff");
    }
  }
  if (view.path && view.path.length > 1) {
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5; ctx.setLineDash([2, 11]);
    ctx.lineCap = "round";
    ctx.beginPath();
    view.path.forEach((p, i) => {
      const cx = p.x * TILE + TILE / 2, cy = p.y * TILE + TILE / 2;
      i === 0 ? ctx.moveTo(cx, cy) : ctx.lineTo(cx, cy);
    });
    ctx.stroke(); ctx.setLineDash([]);
  }

  // units, back row first so overlaps layer naturally
  const sorted = units.filter((u) => u.alive).slice().sort((a, b) => a.y - b.y);
  for (const unit of sorted) {
    const cx = unit.x * TILE + TILE / 2, cy = unit.y * TILE + TILE / 2;
    if (unit.id === view.activeId) {
      const pulse = 30 + Math.sin(view.time / 180) * 3;
      ctx.strokeStyle = "#ffd968"; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(cx, cy, pulse, 0, 7); ctx.stroke();
      ctx.fillStyle = "#ffd968";
      ctx.beginPath();
      ctx.moveTo(cx - 9, cy - TILE / 2 - 1); ctx.lineTo(cx + 9, cy - TILE / 2 - 1);
      ctx.lineTo(cx, cy - TILE / 2 + 11); ctx.closePath(); ctx.fill();
    }
    drawUnitFigure(ctx, unit, cx, cy, TILE, view.time);
    // HP bar with numbers: readable even on the shrunk contact sheet
    const w = 54, bx = cx - w / 2, by = unit.y * TILE + TILE - 15;
    ctx.fillStyle = "rgba(5,20,30,0.82)";
    ctx.fillRect(bx - 2, by - 2, w + 4, 15);
    ctx.fillStyle = unit.side === "enemy" ? "#e04c3a" : "#35b558";
    ctx.fillRect(bx, by, w * Math.max(0, unit.hp / unit.maxHp), 11);
    ctx.fillStyle = "#ffffff"; ctx.font = "900 12.5px Arial"; ctx.textAlign = "center";
    ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, by + 10);
    const badges = [];
    if (unit.soaked > 0) badges.push("💧");
    if (unit.lit > 0) badges.push("🏮");
    if (badges.length) {
      ctx.font = "17px Arial"; ctx.textAlign = "left";
      ctx.fillText(badges.join(""), unit.x * TILE + 3, unit.y * TILE + 20);
    }
    if (unit.boss) {
      ctx.fillStyle = "#ffd968"; ctx.font = "900 14px Arial"; ctx.textAlign = "center";
      ctx.fillText("★ BOSS", cx, unit.y * TILE + 16);
    }
  }

  const mark = (tile, color, width) => {
    if (!tile) return;
    ctx.strokeStyle = color; ctx.lineWidth = width;
    const px = tile.x * TILE, py = tile.y * TILE, c = 15;
    for (const [sx, sy, dx, dy] of [[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(px + sx * TILE + dx * 3, py + sy * TILE + dy * c);
      ctx.lineTo(px + sx * TILE + dx * 3, py + sy * TILE + dy * 3);
      ctx.lineTo(px + sx * TILE + dx * c, py + sy * TILE + dy * 3);
      ctx.stroke();
    }
  };
  mark(view.hover, "#ffffff", 3.5);
  mark(view.cursor, "#ffd968", 4);

  for (const floater of view.floaters || []) {
    const age = (view.time - floater.born) / 1100;
    if (age < 0 || age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.font = `900 ${floater.big ? 34 : 27}px Arial`;
    ctx.textAlign = "center";
    ctx.lineWidth = 5; ctx.strokeStyle = "rgba(5,20,30,0.9)";
    const fx = floater.x * TILE + TILE / 2;
    const fy = floater.y * TILE + 16 - age * 34;
    ctx.strokeText(floater.text, fx, fy);
    ctx.fillStyle = floater.color;
    ctx.fillText(floater.text, fx, fy);
    ctx.globalAlpha = 1;
  }
}

// Small board preview for the mission cards: terrain blocks plus unit dots.
export function drawMissionPreview(canvas, mission) {
  const ctx = canvas.getContext("2d");
  const tw = canvas.width / BOARD_W, th = canvas.height / BOARD_H;
  const colors = { ".": mission.palette.plank, "r": "#a08b74", "k": "#2e7d5b",
    "^": "#c3ccd2", "~": mission.palette.shallow, "#": mission.palette.deep, "B": "#ffd968" };
  for (let y = 0; y < BOARD_H; y++) {
    for (let x = 0; x < BOARD_W; x++) {
      ctx.fillStyle = colors[terrainCharAt(mission, x, y)] || "#888";
      ctx.fillRect(x * tw, y * th, tw - 1, th - 1);
    }
  }
  const dot = (x, y, fill, ring) => {
    ctx.fillStyle = fill; ctx.strokeStyle = ring; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(x * tw + tw / 2, y * th + th / 2, tw * 0.34, 0, 7);
    ctx.fill(); ctx.stroke();
  };
  for (const [, x, y] of mission.players) dot(x, y, "#19e0c8", "#083a44");
  for (const [kind, x, y] of mission.enemies) {
    dot(x, y, kind === "bellkeeper" ? "#ffd968" : "#ff5040", "#4a1410");
  }
  if (mission.beacon) dot(mission.beacon.x, mission.beacon.y, "#fff3b0", "#8a6414");
}

export { key as tileKey };
