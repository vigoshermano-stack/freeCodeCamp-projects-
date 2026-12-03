// Inventory rules as pure functions.
//
// Every change is a movement with a reason and a signature. On-hand quantity is
// derived, never stored as a number somebody can quietly overwrite - that is how
// two counts become three truths.


export const MOVEMENT_KINDS = ["receive", "issue", "count", "adjust", "damage"];

export function movement({ kind, itemId, qty, note = "", actor, clock }) {
  if (!MOVEMENT_KINDS.includes(kind)) throw new Error(`unknown movement kind: ${kind}`);
  if (!Number.isInteger(qty) || qty === 0) throw new Error("qty must be a non-zero integer");
  if (!itemId) throw new Error("itemId is required");
  if (!actor) throw new Error("actor is required - unattributed stock changes are unauditable");
  return {
    id: `${clock.nodeId}:${clock.wall}:${clock.counter}`,
    kind,
    itemId,
    qty: signedQty(kind, qty),
    note,
    actor,
    clock,
  };
}

export function signedQty(kind, qty) {
  if (kind === "issue" || kind === "damage") return -Math.abs(qty);
  if (kind === "receive") return Math.abs(qty);
  // A count or an adjustment already carries its own direction: counting a
  // shelf down from 12 to 9 is a movement of -3, not +3.
  return Math.trunc(qty);
}

/** Count sets an absolute level, so it becomes a delta against current stock. */
export function countDelta(currentOnHand, counted) {
  if (!Number.isInteger(counted) || counted < 0) throw new Error("counted must be >= 0");
  return counted - currentOnHand;
}

export function onHand(movements, itemId) {
  return movements
    .filter((m) => m.itemId === itemId)
    .reduce((sum, m) => sum + m.qty, 0);
}

export function stockLevels(movements, items) {
  const totals = new Map();
  for (const m of movements) {
    totals.set(m.itemId, (totals.get(m.itemId) || 0) + m.qty);
  }
  return items.map((item) => ({
    ...item,
    onHand: totals.get(item.id) || 0,
    reorder: (totals.get(item.id) || 0) <= (item.reorderPoint ?? 0),
  }));
}

export function validateMovement(m, currentOnHand) {
  const errors = [];
  if (!MOVEMENT_KINDS.includes(m.kind)) errors.push(`unknown kind ${m.kind}`);
  if (!Number.isInteger(m.qty) || m.qty === 0) errors.push("qty must be a non-zero integer");
  if (m.kind === "issue" || m.kind === "damage") {
    if (currentOnHand + m.qty < 0) {
      errors.push(`would go negative: on hand ${currentOnHand}, change ${m.qty}`);
    }
  }
  if (Math.abs(m.qty) > 100000) errors.push("implausible quantity - check for a typo");
  if (!m.note && Math.abs(m.qty) > 500) errors.push("adjustments over 500 need a note");
  return { ok: errors.length === 0, errors };
}

/** Merge remote movements without duplicating the ones we already have. */
export function mergeMovements(local, remote) {
  const seen = new Set(local.map((m) => m.id));
  const merged = [...local];
  for (const m of remote) {
    if (!seen.has(m.id)) {
      seen.add(m.id);
      merged.push(m);
    }
  }
  return merged.sort((a, b) => a.clock.wall - b.clock.wall || a.clock.counter - b.clock.counter);
}

export function lowStockReport(levels) {
  return levels.filter((l) => l.reorder).sort((a, b) => a.onHand - b.onHand);
}
