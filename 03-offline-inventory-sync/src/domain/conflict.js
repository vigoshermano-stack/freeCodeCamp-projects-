// Deterministic, field-level merge.
//
// Two people count the same shelf from two trucks. The old approach - "last
// write wins on the row" - loses the price fix just because the other phone was
// slower. This merges per field: the price from phone A and the quantity from
// phone B both survive if they touched different fields.
//
// Determinism matters more than fairness: every device must reach the same
// answer without asking a server, otherwise two devices that never sync directly
// will disagree forever.


import { compare } from "./clock.js";

export const FIELDS = ["name", "sku", "quantity", "unit", "location", "unitPrice"];

export function emptyItem(id) {
  return { id, fields: {}, deleted: null };
}

/** Wrap a raw value so it carries its own clock. */
export function setField(item, field, value, clock) {
  return {
    ...item,
    fields: { ...item.fields, [field]: { value, clock } },
  };
}

/** Later clock wins; ties are broken by nodeId inside compare(). */
export function pickWinner(a, b) {
  if (!a) return b;
  if (!b) return a;
  return compare(a.clock, b.clock) >= 0 ? a : b;
}

/**
 * Merge two versions of one item. A delete is just another stamped write, so
 * "delete on phone A, edit on phone B" resolves the same way on every device.
 */
export function mergeItem(local, remote) {
  if (!local) return remote;
  if (!remote) return local;
  if (local.id !== remote.id) throw new Error("cannot merge different items");

  const fields = { ...local.fields };
  for (const [field, entry] of Object.entries(remote.fields || {})) {
    fields[field] = pickWinner(fields[field], entry);
  }

  // A tombstone only wins if it is newer than every surviving field edit.
  // Otherwise "deleted at 10:00, counted again at 10:05" would erase the
  // count, and the shelf would come back from the dead on some devices only.
  const tombstone = pickWinner(local.deleted, remote.deleted) || null;
  const newestField = Object.values(fields).reduce(
    (best, entry) => pickWinner(best, entry),
    null,
  );
  const deleted = tombstone && (!newestField || compare(tombstone.clock, newestField.clock) > 0)
    ? tombstone
    : null;
  return { id: local.id, fields, deleted };
}

/** Merge whole collections by id. Order of input does not affect the result. */
export function mergeCollection(localItems, remoteItems) {
  const byId = new Map();
  for (const item of localItems) byId.set(item.id, item);
  for (const item of remoteItems) {
    const existing = byId.get(item.id);
    byId.set(item.id, existing ? mergeItem(existing, item) : item);
  }
  return [...byId.values()];
}

/** Readable values, tombstones dropped. */
export function materialize(items) {
  return items
    .filter((item) => !item.deleted)
    .map((item) => {
      const row = { id: item.id };
      for (const [field, entry] of Object.entries(item.fields)) {
        row[field] = entry.value;
      }
      return row;
    })
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
}

/** Fields that differed before the merge - used for the "what changed" banner. */
export function conflictsBetween(local, remote) {
  const out = [];
  const fields = new Set([...Object.keys(local.fields), ...Object.keys(remote.fields)]);
  for (const field of fields) {
    const a = local.fields[field];
    const b = remote.fields[field];
    if (!a || !b) continue;
    if (a.value !== b.value) {
      out.push({ field, local: a.value, remote: b.value, winner: pickWinner(a, b).value });
    }
  }
  if (Boolean(local.deleted) !== Boolean(remote.deleted)) {
    out.push({ field: "__deleted", local: Boolean(local.deleted), remote: Boolean(remote.deleted) });
  }
  return out;
}
