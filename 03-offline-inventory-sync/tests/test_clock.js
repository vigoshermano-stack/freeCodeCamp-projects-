import assert from "node:assert/strict";
import { describe, it } from "./harness.js";
import {
  clampDrift,
  compare,
  createClock,
  fromStamp,
  observe,
  tick,
  toStamp,
} from "../src/domain/clock.js";

describe("hybrid logical clock", () => {
  it("starts at zero", () => {
    const c = createClock("phone-a", 1000);
    assert.equal(c.wall, 1000);
    assert.equal(c.counter, 0);
  });

  it("rejects a missing node id", () => {
    assert.throws(() => createClock(""));
  });

  it("advances the wall time when time moves forward", () => {
    const c = tick(createClock("a", 1000), 1200);
    assert.equal(c.wall, 1200);
    assert.equal(c.counter, 0);
  });

  it("increments the counter inside the same millisecond", () => {
    let c = createClock("a", 1000);
    c = tick(c, 1000);
    c = tick(c, 1000);
    assert.equal(c.wall, 1000);
    assert.equal(c.counter, 2);
  });

  it("keeps ordering when the device clock jumps backwards", () => {
    const early = tick(createClock("a", 5000), 5000);
    const late = tick(early, 4990);
    assert.equal(compare(late, early), 1);
    assert.equal(late.counter, 2);
  });

  it("takes the later of the two clocks on merge", () => {
    const local = { nodeId: "a", wall: 1000, counter: 0 };
    const remote = { nodeId: "b", wall: 2000, counter: 0 };
    const merged = observe(local, remote, 1500);
    assert.equal(merged.wall, 2000);
    assert.equal(merged.counter, 1);
  });

  it("beats both counters when both stamps are equal", () => {
    const local = { nodeId: "a", wall: 1000, counter: 4 };
    const remote = { nodeId: "b", wall: 1000, counter: 7 };
    const merged = observe(local, remote, 1000);
    assert.equal(merged.counter, 8);
  });

  it("is a total order across devices", () => {
    const a = { nodeId: "a", wall: 10, counter: 1 };
    const b = { nodeId: "b", wall: 10, counter: 1 };
    assert.equal(compare(a, b), -1);
    assert.equal(compare(b, a), 1);
    assert.equal(compare(a, a), 0);
  });

  it("round-trips a stamp", () => {
    const stamp = toStamp({ nodeId: "truck-7", wall: 1712345678901, counter: 42 });
    assert.deepEqual(fromStamp(stamp), { wall: 1712345678901, counter: 42, nodeId: "truck-7" });
  });

  it("sorts stamps lexicographically in time order", () => {
    const older = toStamp({ nodeId: "a", wall: 1000, counter: 9 });
    const newer = toStamp({ nodeId: "a", wall: 1001, counter: 0 });
    assert.ok(older < newer);
  });

  it("rejects a malformed stamp", () => {
    assert.throws(() => fromStamp("not-a-stamp"));
  });

  it("clamps a device stuck in the future", () => {
    const clamped = clampDrift({ nodeId: "a", wall: 9e12, counter: 3 }, 1000);
    assert.ok(clamped.wall <= 1000 + 5 * 60 * 1000);
    assert.equal(clamped.clamped, true);
  });
});
