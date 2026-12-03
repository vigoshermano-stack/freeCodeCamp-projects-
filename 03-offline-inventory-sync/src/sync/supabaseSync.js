// Push an outbox to Supabase, correctly, from a truck.
//
// Rules this encodes:
//
// - One batch is one transaction: either every movement lands or none does, so a
//   dropped connection never half-applies a count.
// - Idempotency keys: a retry after a timeout must not double-receive stock.
//   Every movement id is a client-generated primary key, so a duplicate insert is
//   a no-op instead of 40 extra units.
// - Backoff with jitter: forty phones retrying in lockstep will keep the tower
//   saturated long after signal returns.
// - The outbox is only cleared after an acknowledged write.


export const MAX_ATTEMPTS = 6;
export const BASE_DELAY_MS = 500;
export const MAX_DELAY_MS = 30_000;

export function backoffDelay(attempt, random = Math.random) {
  const capped = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** Math.max(0, attempt - 1));
  return Math.round(capped / 2 + random() * (capped / 2));
}

export function isRetryable(error) {
  if (!error) return false;
  if (error.offline) return true;
  const status = error.status ?? error.statusCode;
  if (status === 408 || status === 429) return true;
  if (typeof status === "number" && status >= 500) return true;
  // Network-level failures arrive without a status at all.
  return status === undefined && /fetch|network|timeout/i.test(String(error.message || ""));
}

export function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function dedupe(outbox) {
  const seen = new Set();
  return outbox.filter((m) => {
    if (seen.has(m.id)) return false;
    seen.add(m.id);
    return true;
  });
}

/**
 * Flush the outbox. `client` is injected so tests never touch the network:
 * it only needs `.pushMovements(rows)` returning `{ data, error }`.
 */
export async function flush({
  outbox,
  client,
  batchSize = 25,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  random = Math.random,
  onProgress = () => {},
  maxAttempts = MAX_ATTEMPTS,
  online = true,
}) {
  if (!online) return { sent: [], remaining: outbox, status: "offline" };
  if (!client) throw new Error("a sync client is required");

  const queue = dedupe(outbox);
  const sent = [];
  let remaining = [...queue];

  for (const batch of chunk(queue, batchSize)) {
    let attempt = 0;
    let accepted = false;
    let lastError = null;

    while (!accepted && attempt < maxAttempts) {
      attempt += 1;
      const { data, error } = await client.pushMovements(batch);
      if (!error) {
        accepted = true;
        const ids = new Set((data || batch).map((row) => row.id));
        for (const row of batch) if (ids.has(row.id)) sent.push(row.id);
        remaining = remaining.filter((row) => !ids.has(row.id));
        onProgress({ sent: sent.length, remaining: remaining.length });
        break;
      }
      lastError = error;
      if (!isRetryable(error)) break;
      await sleep(backoffDelay(attempt, random));
    }

    if (!accepted) {
      return {
        sent,
        remaining,
        status: isRetryable(lastError) ? "deferred" : "failed",
        error: lastError,
        attempts: attempt,
      };
    }
  }

  return { sent, remaining, status: remaining.length === 0 ? "synced" : "partial" };
}

/**
 * On reconnect, pull server state and merge before pushing. Pushing first can
 * resurrect a delete that another device already committed.
 */
export async function pullThenPush({ client, mergeRemote, outbox, ...rest }) {
  const { data, error } = await client.pullSince(rest.since ?? null);
  if (error) return { status: "pull-failed", error, sent: [], remaining: outbox };
  const merged = mergeRemote(data || []);
  const result = await flush({ client, outbox, ...rest });
  return { ...result, merged };
}
