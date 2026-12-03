// Versioned, crash-safe local storage.
//
// A warehouse app dies mid-write: the phone locks, the browser tabs away, storage
// fills up. Two rules keep that from costing a count:
//
// 1. Write the new payload to a scratch key first, then swap. A half-written
//    document is never the live one.
// 2. Migrate on read. Version 1 payloads from last season still open.


export const SCHEMA_VERSION = 2;
export const LIVE_KEY = "inventory.v2";
export const SCRATCH_KEY = "inventory.v2.scratch";
export const LEGACY_KEY = "inventory.v1";

export function emptyState() {
  return {
    version: SCHEMA_VERSION,
    items: [],
    movements: [],
    outbox: [],
    clock: { nodeId: "", wall: 0, counter: 0 },
    lastSyncedAt: null,
  };
}

export function migrate(raw) {
  if (!raw || typeof raw !== "object") return emptyState();
  if (raw.version === SCHEMA_VERSION) return { ...emptyState(), ...raw };

  if (raw.version === 1 || raw.items) {
    // v1 kept a scalar quantity on the item; v2 derives it from movements.
    const movements = (raw.items || [])
      .filter((item) => Number.isFinite(item.quantity) && item.quantity !== 0)
      .map((item, index) => ({
        id: `migrated:${item.id}:${index}`,
        kind: "count",
        itemId: item.id,
        qty: item.quantity,
        note: "opening balance migrated from v1",
        actor: "system:migration",
        clock: { nodeId: "system", wall: index, counter: 0 },
      }));
    return {
      ...emptyState(),
      items: (raw.items || []).map(({ quantity, ...rest }) => rest),
      movements,
      outbox: [],
    };
  }

  return emptyState();
}

function safeParse(text) {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function load(storage) {
  // A crash between scratch write and swap leaves both keys behind. The
  // scratch copy was written last, so it is the newest - read it first and
  // finish the swap the crashed write never completed.
  const scratch = safeParse(storage.getItem(SCRATCH_KEY));
  if (scratch) {
    storage.setItem(LIVE_KEY, storage.getItem(SCRATCH_KEY));
    storage.removeItem(SCRATCH_KEY);
    return { state: migrate(scratch), recovered: true };
  }

  const live = safeParse(storage.getItem(LIVE_KEY));
  if (live) return { state: migrate(live), recovered: false };

  const legacy = safeParse(storage.getItem(LEGACY_KEY));
  if (legacy) return { state: migrate(legacy), recovered: false, migrated: true };

  return { state: emptyState(), recovered: false };
}

/**
 * Returns a result instead of throwing: a full disk must not crash the app
 * while a driver is holding the phone.
 */
export function save(storage, state) {
  const payload = JSON.stringify({ ...state, version: SCHEMA_VERSION, savedAt: Date.now() });
  try {
    storage.setItem(SCRATCH_KEY, payload);
    storage.setItem(LIVE_KEY, payload);
    storage.removeItem(SCRATCH_KEY);
    return { ok: true, bytes: payload.length };
  } catch (error) {
    const quota = /quota|exceeded/i.test(String(error && error.message));
    if (quota) {
      // Read-only mode beats losing the queue: tell the user, stop writing.
      return { ok: false, reason: "quota", message: "Device storage is full. Export and clear old movements." };
    }
    return { ok: false, reason: "unknown", message: String(error && error.message) };
  }
}

export function clear(storage) {
  storage.removeItem(LIVE_KEY);
  storage.removeItem(SCRATCH_KEY);
}

/** In-memory storage with the same surface, for tests and private-mode fallback. */
export function memoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
    _map: map,
  };
}
