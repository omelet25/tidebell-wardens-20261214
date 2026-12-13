// Mouse and keyboard input. This module only translates events into tile
// coordinates and named commands; game-state.js decides what they mean.

import { TILE } from "./render-board.js";
import { BOARD_W, BOARD_H } from "./terrain-and-maps.js";

export function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / rect.width * BOARD_W);
  const y = Math.floor((event.clientY - rect.top) / rect.height * BOARD_H);
  if (x < 0 || y < 0 || x >= BOARD_W || y >= BOARD_H) return null;
  return { x, y };
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener("mousemove", (event) => {
    const tile = tileFromEvent(canvas, event);
    if (tile) handlers.onHover(tile);
  });
  canvas.addEventListener("mouseleave", () => handlers.onHover(null));
  canvas.addEventListener("click", (event) => {
    const tile = tileFromEvent(canvas, event);
    if (tile) handlers.onTile(tile);
  });
  canvas.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    handlers.onCommand("cancel");
  });

  const button = (id, command) => {
    document.getElementById(id).addEventListener("click", () => handlers.onCommand(command));
  };
  button("btn-ability", "ability");
  button("btn-undo", "undo");
  button("btn-delay", "delay");
  button("btn-wait", "wait");
  button("btn-threat", "threat");
  button("btn-sound", "sound");
  button("btn-help", "help");
  button("btn-help-close", "help-close");
  button("btn-missions", "missions");
  button("btn-restart", "restart");
  button("btn-next", "next");
  button("btn-retry", "retry");
  button("btn-result-missions", "missions");

  window.addEventListener("keydown", (event) => {
    const k = event.key.toLowerCase();
    const moves = {
      arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
      arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    };
    if (moves[k]) {
      event.preventDefault();
      handlers.onCursorMove(moves[k][0], moves[k][1]);
    } else if (k === "enter" || k === " ") {
      event.preventDefault();
      handlers.onCommand("confirm-cursor");
    } else if (k === "escape") handlers.onCommand("cancel");
    else if (k === "q") handlers.onCommand("ability");
    else if (k === "e") handlers.onCommand("wait");
    else if (k === "t") handlers.onCommand("threat");
    else if (k === "m") handlers.onCommand("sound");
    else if (k === "u") handlers.onCommand("undo");
  });
}

export { TILE };
