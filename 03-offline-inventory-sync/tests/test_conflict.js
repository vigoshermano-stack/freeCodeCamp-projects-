import assert from "node:assert/strict";
import { describe, it } from "./harness.js";
import {
  conflictsBetween,
  emptyItem,
  materialize,
  mergeCollection,
  mergeItem,
  setField,
} from "../src/domain/conflict.js";

function stamp(nodeId, wall, counter = 0) {
  return { nodeId, wall, counter };
}

function item(id, entries, deleted = null) {
  let next = emptyItem(id);
  for (const [field, value, clock] of entries) next = setField(next, field, value, clock);
  return { ...next, deleted };
}

describe("field-level merge", () => {
  it("keeps the newer value for a field", () => {
    const a = item("i1", [["quantity", 10, stamp("a", 100)]]);
    const b = item("i1", [["quantity", 12, stamp("b", 200)]]);
    assert.equal(mergeItem(a, b).fields.quantity.value, 12);
  });

  it("keeps both edits when they touch different fields", () => {
    const a = item("i1", [["quantity", 10, stamp("a", 300)]]);
    const b = item("i1", [["unitPrice", 12.5, stamp("b", 200)]]);
    const merged = mergeItem(a, b);
    assert.equal(merged.fields.quantity.value, 10);
    assert.equal(merged.fields.unitPrice.value, 12.5);
  });

  it("produces the same result whichever side arrives first", () => {
    const a = item("i1", [["quantity", 10, stamp("a", 300)], ["name", "Bolt", stamp("a", 100)]]);
    const b = item("i1", [["quantity", 8, stamp("b", 200)], ["name", "Bolt M8", stamp("b", 400)]]);
    const forward = materialize([mergeItem(a, b)]);
    const backward = materialize([mergeItem(b, a)]);
    assert.deepEqual(forward, backward);
  });

  it("breaks an exact tie by node id, not by arrival", () => {
    const a = item("i1", [["location", "A1", stamp("alpha", 500)]]);
    const b = item("i1", [["location", "B2", stamp("bravo", 500)]]);
    const forward = mergeItem(a, b).fields.location.value;
    const backward = mergeItem(b, a).fields.location.value;
    assert.equal(forward, backward, "both devices must agree");
    assert.equal(forward, "B2", "higher node id wins the tie");
  });

  it("treats a delete as a stamped write", () => {
    const live = item("i1", [["quantity", 5, stamp("a", 100)]]);
    const tombstone = { ...live, deleted: { value: true, clock: stamp("b", 200) } };
    assert.equal(materialize([mergeItem(live, tombstone)]).length, 0);
  });

  it("revives an item when the edit is newer than the delete", () => {
    const dead = { ...item("i1", []), deleted: { value: true, clock: stamp("a", 100) } };
    const edited = item("i1", [["quantity", 3, stamp("b", 200)]]);
    assert.equal(materialize([mergeItem(dead, edited)]).length, 1);
  });

  it("rejects merging two different items", () => {
    assert.throws(() => mergeItem(item("i1", []), item("i2", [])));
  });

  it("merges collections by id, order-independent", () => {
    const local = [item("i1", [["quantity", 10, stamp("a", 300)]]), item("i2", [["quantity", 1, stamp("a", 100)]])];
    const remote = [item("i1", [["quantity", 4, stamp("b", 200)]]), item("i3", [["quantity", 7, stamp("b", 100)]])];
    const one = materialize(mergeCollection(local, remote));
    const two = materialize(mergeCollection(remote, local));
    assert.deepEqual(one, two);
    assert.equal(one.length, 3);
  });

  it("reports which fields actually clashed", () => {
    const a = item("i1", [["quantity", 10, stamp("a", 100)], ["location", "A1", stamp("a", 100)]]);
    const b = item("i1", [["quantity", 9, stamp("b", 200)], ["location", "A1", stamp("b", 200)]]);
    const clashes = conflictsBetween(a, b);
    assert.equal(clashes.length, 1);
    assert.equal(clashes[0].field, "quantity");
    assert.equal(clashes[0].winner, 9);
  });

  it("flags a delete-versus-edit disagreement", () => {
    const live = item("i1", [["quantity", 5, stamp("a", 100)]]);
    const dead = { ...live, deleted: { value: true, clock: stamp("b", 200) } };
    const fields = conflictsBetween(live, dead).map((c) => c.field);
    assert.ok(fields.includes("__deleted"));
  });

  it("sorting is stable regardless of merge history", () => {
    const rows = materialize([
      item("b", [["name", "Washer", stamp("a", 1)]]),
      item("a", [["name", "Bolt", stamp("a", 1)]]),
    ]);
    assert.deepEqual(rows.map((r) => r.id), ["a", "b"]);
  });
});
