// Unit-by-unit initiative: wardens and fog creatures interleaved by speed
// in one visible queue, rebuilt each round. Delay pushes a unit back in the
// queue; the dead fall out of it immediately.

export function buildQueue(units) {
  return units
    .filter((u) => u.alive && u.side !== "beacon")
    .slice()
    .sort((a, b) => (b.speed - a.speed) ||
      (a.side === b.side ? a.id - b.id : a.side === "player" ? -1 : 1));
}

export function pruneQueue(queue) {
  for (let i = queue.length - 1; i >= 0; i--) {
    if (!queue[i].alive) queue.splice(i, 1);
  }
  return queue;
}

// Move the unit at `index` three places later (or to the end). Returns the
// new index, or -1 when delaying is impossible.
export function delayInQueue(queue, index) {
  if (index < 0 || index >= queue.length - 1) return -1;
  const [unit] = queue.splice(index, 1);
  const target = Math.min(queue.length, index + 3);
  queue.splice(target, 0, unit);
  unit.delayed = true;
  return target;
}

export function queueLabel(unit) {
  if (unit.side === "player") return `${unit.name}`;
  return unit.className.replace("Fog ", "").replace("Brine ", "").replace("Kelp ", "")
    .replace("Ballast ", "").replace("Drowned Bellkeeper", "Keeper ★");
}
