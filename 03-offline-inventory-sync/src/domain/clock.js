// Hybrid logical clock.
//
// Wall clocks on a phone in a basement drift and get set backwards. A hybrid
// logical clock keeps the wall time for human-readable ordering but guarantees a
// strictly increasing counter even when the clock jumps back, and it merges
// cleanly when two devices meet.
//
// Nothing here reads the system clock: callers pass `now`. That makes every
// function pure and lets the tests pin time exactly.


export const MAX_DRIFT_MS = 5 * 60 * 1000;

export function createClock(nodeId, now = 0) {
  if (!nodeId) throw new Error("nodeId is required");
  return { nodeId, wall: Math.max(0, Math.trunc(now)), counter: 0 };
}

/** Advance the clock for a local event. */
export function tick(clock, now) {
  const wall = Math.max(0, Math.trunc(now));
  if (wall > clock.wall) {
    return { ...clock, wall, counter: 0 };
  }
  // Same millisecond or the clock moved backwards: keep ordering by counter.
  return { ...clock, counter: clock.counter + 1 };
}

/** Merge a remote stamp we just received (or sent) into the local clock. */
export function observe(clock, remote, now) {
  const wall = Math.max(0, Math.trunc(now));
  const maxWall = Math.max(clock.wall, remote.wall, wall);
  let counter;
  if (maxWall === clock.wall && maxWall === remote.wall) {
    counter = Math.max(clock.counter, remote.counter) + 1;
  } else if (maxWall === clock.wall) {
    counter = clock.counter + 1;
  } else if (maxWall === remote.wall) {
    counter = remote.counter + 1;
  } else {
    counter = 0;
  }
  return { ...clock, wall: maxWall, counter };
}

/** Total order: wall, then counter, then nodeId so ties still resolve. */
export function compare(a, b) {
  if (a.wall !== b.wall) return a.wall < b.wall ? -1 : 1;
  if (a.counter !== b.counter) return a.counter < b.counter ? -1 : 1;
  if (a.nodeId === b.nodeId) return 0;
  return a.nodeId < b.nodeId ? -1 : 1;
}

export function isAfter(a, b) {
  return compare(a, b) > 0;
}

/** Compact, sortable, URL-safe stamp for a database column. */
export function toStamp(clock) {
  const wall = String(clock.wall).padStart(13, "0");
  const counter = String(clock.counter).padStart(4, "0");
  return `${wall}-${counter}-${clock.nodeId}`;
}

export function fromStamp(stamp) {
  const match = /^(\d{13})-(\d{4})-(.+)$/.exec(String(stamp));
  if (!match) throw new Error(`malformed stamp: ${stamp}`);
  return { wall: Number(match[1]), counter: Number(match[2]), nodeId: match[3] };
}

/**
 * A remote stamp far in the future usually means a bad device clock, not a
time traveller. Clamp instead of letting one phone poison the whole log.
 */
export function clampDrift(clock, now, maxDrift = MAX_DRIFT_MS) {
  const ceiling = Math.trunc(now) + maxDrift;
  if (clock.wall <= ceiling) return clock;
  return { ...clock, wall: ceiling, counter: 0, clamped: true };
}
