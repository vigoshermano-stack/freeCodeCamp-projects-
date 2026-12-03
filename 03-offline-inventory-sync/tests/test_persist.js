import assert from "node:assert/strict";
import { describe, it } from "./harness.js";
import {
  LEGACY_KEY,
  LIVE_KEY,
  SCHEMA_VERSION,
  SCRATCH_KEY,
  clear,
  emptyState,
  load,
  memoryStorage,
  migrate,
  save,
} from "../src/store/persist.js";

describe("local persistence", () => {
  it("starts empty when nothing is stored", () => {
    const { state, recovered } = load(memoryStorage());
    assert.deepEqual(state.items, []);
    assert.equal(recovered, false);
  });

  it("round-trips state", () => {
    const storage = memoryStorage();
    const state = { ...emptyState(), items: [{ id: "i1" }] };
    assert.equal(save(storage, state).ok, true);
    assert.deepEqual(load(storage).state.items, [{ id: "i1" }]);
  });

  it("leaves no scratch copy behind after a clean write", () => {
    const storage = memoryStorage();
    save(storage, emptyState());
    assert.equal(storage.getItem(SCRATCH_KEY), null);
    assert.ok(storage.getItem(LIVE_KEY));
  });

  it("recovers the newer scratch copy after a crash mid-write", () => {
    const storage = memoryStorage({
      [LIVE_KEY]: JSON.stringify({ ...emptyState(), items: [{ id: "old" }] }),
      [SCRATCH_KEY]: JSON.stringify({ ...emptyState(), items: [{ id: "new" }] }),
    });
    const { state, recovered } = load(storage);
    assert.equal(recovered, true);
    assert.equal(state.items[0].id, "new");
  });

  it("migrates a v1 payload with scalar quantities into movements", () => {
    const storage = memoryStorage({
      [LEGACY_KEY]: JSON.stringify({
        version: 1,
        items: [
          { id: "i1", name: "Bolt", quantity: 12 },
          { id: "i2", name: "Washer", quantity: 0 },
        ],
      }),
    });
    const { state, migrated } = load(storage);
    assert.equal(migrated, true);
    assert.equal(state.version, SCHEMA_VERSION);
    assert.equal(state.movements.length, 1);
    assert.equal(state.movements[0].qty, 12);
    assert.equal(state.items[0].quantity, undefined);
  });

  it("survives a corrupt payload instead of crashing", () => {
    const { state } = load(memoryStorage({ [LIVE_KEY]: "{not json" }));
    assert.deepEqual(state.items, []);
  });

  it("reports a full disk instead of throwing", () => {
    const broken = memoryStorage();
    broken.setItem = () => {
      throw new Error("QuotaExceededError: The quota has been exceeded.");
    };
    const result = save(broken, emptyState());
    assert.equal(result.ok, false);
    assert.equal(result.reason, "quota");
  });

  it("reports an unknown failure reason", () => {
    const broken = memoryStorage();
    broken.setItem = () => {
      throw new Error("SecurityError: storage disabled");
    };
    assert.equal(save(broken, emptyState()).reason, "unknown");
  });

  it("migrate is idempotent", () => {
    const once = migrate({ version: 1, items: [{ id: "i1", quantity: 3 }] });
    const twice = migrate(once);
    assert.deepEqual(twice.movements, once.movements);
  });

  it("clears both keys", () => {
    const storage = memoryStorage();
    save(storage, emptyState());
    clear(storage);
    assert.equal(storage.getItem(LIVE_KEY), null);
    assert.equal(storage.getItem(SCRATCH_KEY), null);
  });

  it("behaves like Storage for getItem/setItem/removeItem", () => {
    const storage = memoryStorage();
    storage.setItem("k", 1);
    assert.equal(storage.getItem("k"), "1");
    assert.equal(storage.length, 1);
    storage.removeItem("k");
    assert.equal(storage.length, 0);
  });
});
