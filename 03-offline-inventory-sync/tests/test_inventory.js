import assert from "node:assert/strict";
import { describe, it } from "./harness.js";
import {
  countDelta,
  lowStockReport,
  mergeMovements,
  movement,
  onHand,
  stockLevels,
  validateMovement,
} from "../src/domain/inventoryReducer.js";

const clock = (wall, counter = 0, nodeId = "truck") => ({ nodeId, wall, counter });

function mv(kind, qty, overrides = {}) {
  return movement({ kind, itemId: "i1", qty, actor: "dana", clock: clock(100), ...overrides });
}

describe("inventory movements", () => {
  it("signs an issue as negative", () => {
    assert.equal(mv("issue", 5).qty, -5);
  });

  it("keeps a receive positive even if typed negative", () => {
    assert.equal(mv("receive", -6).qty, 6);
  });

  it("keeps the direction of a downward count", () => {
    const delta = countDelta(12, 9);
    const counted = mv("count", delta);
    assert.equal(counted.qty, -3);
    assert.equal(onHand([mv("receive", 12), counted], "i1"), 9);
  });

  it("keeps the sign of an explicit adjustment", () => {
    assert.equal(mv("adjust", -4).qty, -4);
  });

  it("rejects a zero movement", () => {
    assert.throws(() => mv("receive", 0));
  });

  it("rejects a fractional quantity", () => {
    assert.throws(() => mv("receive", 2.5));
  });

  it("requires an actor so changes stay auditable", () => {
    assert.throws(() => mv("receive", 1, { actor: "" }));
  });

  it("rejects an unknown movement kind", () => {
    assert.throws(() => mv("vanish", 1));
  });

  it("derives on-hand from movements", () => {
    const list = [mv("receive", 10), mv("issue", 3), mv("damage", 2)];
    assert.equal(onHand(list, "i1"), 5);
  });

  it("ignores other items when totalling", () => {
    const list = [mv("receive", 10), mv("receive", 4, { itemId: "i2" })];
    assert.equal(onHand(list, "i1"), 10);
  });

  it("turns a physical count into the right delta", () => {
    assert.equal(countDelta(12, 9), -3);
    assert.equal(countDelta(0, 4), 4);
  });

  it("refuses a negative count", () => {
    assert.throws(() => countDelta(5, -1));
  });

  it("flags an issue that would oversell", () => {
    const issue = mv("issue", 8);
    const result = validateMovement(issue, 5);
    assert.equal(result.ok, false);
    assert.match(result.errors[0], /negative/);
  });

  it("allows an issue that exactly empties the shelf", () => {
    assert.equal(validateMovement(mv("issue", 5), 5).ok, true);
  });

  it("demands a note on a large adjustment", () => {
    const big = mv("adjust", 900);
    assert.equal(validateMovement(big, 1000).ok, false);
  });

  it("rejects an implausible quantity", () => {
    assert.equal(validateMovement(mv("receive", 500000), 0).ok, false);
  });

  it("marks items at or below the reorder point", () => {
    const items = [{ id: "i1", reorderPoint: 5 }, { id: "i2", reorderPoint: 0 }];
    const levels = stockLevels([mv("receive", 5)], items);
    assert.equal(levels.find((l) => l.id === "i1").reorder, true);
    assert.equal(levels.find((l) => l.id === "i2").reorder, true);
  });

  it("sorts the low-stock report by urgency", () => {
    const items = [{ id: "i1", reorderPoint: 5 }, { id: "i2", reorderPoint: 5 }];
    const list = [mv("receive", 1), mv("receive", 3, { itemId: "i2" })];
    const report = lowStockReport(stockLevels(list, items));
    assert.deepEqual(report.map((r) => r.id), ["i1", "i2"]);
  });

  it("merges movements without duplicating a retried batch", () => {
    const local = [mv("receive", 10)];
    const remote = [mv("receive", 10), mv("issue", 1, { clock: clock(200) })];
    assert.equal(mergeMovements(local, remote).length, 2);
  });

  it("gives every movement a stable id from its clock", () => {
    assert.equal(mv("receive", 1).id, "truck:100:0");
  });

  it("orders merged history by clock", () => {
    const later = mv("issue", 1, { clock: clock(500) });
    const earlier = mv("receive", 2, { clock: clock(100) });
    const merged = mergeMovements([later], [earlier]);
    assert.deepEqual(merged.map((m) => m.clock.wall), [100, 500]);
  });
});
