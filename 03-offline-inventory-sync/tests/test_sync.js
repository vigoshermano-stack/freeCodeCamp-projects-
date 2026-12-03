import assert from "node:assert/strict";
import { describe, it } from "./harness.js";
import {
  MAX_DELAY_MS,
  backoffDelay,
  chunk,
  dedupe,
  flush,
  isRetryable,
  pullThenPush,
} from "../src/sync/supabaseSync.js";

const noSleep = () => Promise.resolve();
const fixed = () => 0.5;

function rows(...ids) {
  return ids.map((id) => ({ id }));
}

/** Client that succeeds on the Nth call, failing with `error` before that. */
function flakyClient(succeedOn, error = { status: 503, message: "upstream" }, data) {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    async pushMovements(batch) {
      calls += 1;
      if (calls >= succeedOn) return { data: data ?? batch, error: null };
      return { data: null, error };
    },
  };
}

describe("sync outbox", () => {
  it("grows the delay with each attempt", () => {
    assert.ok(backoffDelay(1, fixed) < backoffDelay(3, fixed));
  });

  it("caps the delay so phones do not hammer the tower", () => {
    assert.ok(backoffDelay(20, fixed) <= MAX_DELAY_MS);
  });

  it("adds jitter so retries spread out", () => {
    assert.notEqual(backoffDelay(4, () => 0), backoffDelay(4, () => 0.99));
  });

  it("treats 5xx, 408, 429 and network errors as retryable", () => {
    assert.equal(isRetryable({ status: 503 }), true);
    assert.equal(isRetryable({ statusCode: 429 }), true);
    assert.equal(isRetryable({ status: 408 }), true);
    assert.equal(isRetryable({ offline: true }), true);
    assert.equal(isRetryable({ message: "Failed to fetch" }), true);
  });

  it("does not retry a validation error", () => {
    assert.equal(isRetryable({ status: 422, message: "bad row" }), false);
    assert.equal(isRetryable(null), false);
  });

  it("chunks the outbox into batches", () => {
    assert.deepEqual(chunk([1, 2, 3, 4, 5], 2).map((b) => b.length), [2, 2, 1]);
  });

  it("removes duplicate movement ids before sending", () => {
    assert.equal(dedupe(rows("a", "a", "b")).length, 2);
  });

  it("clears the outbox after the server acknowledges", async () => {
    const result = await flush({ outbox: rows("a", "b"), client: flakyClient(1), sleep: noSleep });
    assert.equal(result.status, "synced");
    assert.deepEqual(result.sent, ["a", "b"]);
    assert.deepEqual(result.remaining, []);
  });

  it("retries then succeeds without duplicating rows", async () => {
    const client = flakyClient(3);
    const result = await flush({ outbox: rows("a"), client, sleep: noSleep, random: fixed });
    assert.equal(result.status, "synced");
    assert.equal(client.calls, 3);
    assert.deepEqual(result.sent, ["a"]);
  });

  it("gives up after the attempt budget and keeps the queue", async () => {
    const client = flakyClient(99);
    const result = await flush({ outbox: rows("a"), client, sleep: noSleep, maxAttempts: 3 });
    assert.equal(result.status, "deferred");
    assert.deepEqual(result.remaining, rows("a"));
    assert.equal(result.attempts, 3);
  });

  it("stops immediately on a permanent error", async () => {
    const client = flakyClient(99, { status: 400, message: "constraint violation" });
    const result = await flush({ outbox: rows("a"), client, sleep: noSleep });
    assert.equal(result.status, "failed");
    assert.equal(client.calls, 1);
  });

  it("does nothing while offline", async () => {
    const client = flakyClient(1);
    const result = await flush({ outbox: rows("a"), client, online: false });
    assert.equal(result.status, "offline");
    assert.equal(client.calls, 0);
  });

  it("keeps rows the server did not acknowledge", async () => {
    const client = flakyClient(1, null, [{ id: "a" }]);
    const result = await flush({ outbox: rows("a", "b"), client, sleep: noSleep });
    assert.deepEqual(result.sent, ["a"]);
    assert.deepEqual(result.remaining, rows("b"));
    assert.equal(result.status, "partial");
  });

  it("sends multiple batches in order", async () => {
    const seen = [];
    const client = {
      async pushMovements(batch) {
        seen.push(batch.map((r) => r.id));
        return { data: batch, error: null };
      },
    };
    await flush({ outbox: rows("a", "b", "c"), client, batchSize: 2, sleep: noSleep });
    assert.deepEqual(seen, [["a", "b"], ["c"]]);
  });

  it("pulls before pushing so a delete is not resurrected", async () => {
    const order = [];
    const client = {
      async pullSince() {
        order.push("pull");
        return { data: [{ id: "remote" }], error: null };
      },
      async pushMovements(batch) {
        order.push("push");
        return { data: batch, error: null };
      },
    };
    const result = await pullThenPush({
      client,
      outbox: rows("a"),
      mergeRemote: (remote) => remote.length,
      sleep: noSleep,
    });
    assert.deepEqual(order, ["pull", "push"]);
    assert.equal(result.merged, 1);
  });

  it("reports a failed pull without pushing", async () => {
    let pushed = false;
    const client = {
      async pullSince() {
        return { data: null, error: { status: 500 } };
      },
      async pushMovements(batch) {
        pushed = true;
        return { data: batch, error: null };
      },
    };
    const result = await pullThenPush({ client, outbox: rows("a"), mergeRemote: (r) => r });
    assert.equal(result.status, "pull-failed");
    assert.equal(pushed, false);
  });

  it("requires a client", async () => {
    await assert.rejects(() => flush({ outbox: [], client: null }));
  });
});
