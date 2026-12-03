# Architecture: offline first, merge later

```
  UI (React)
     |  dispatch movement
  Redux slice ............ pure domain rules
     |                     clock.js | conflict.js | inventoryReducer.js
  localStorage (versioned, scratch-then-swap)
     |
  outbox  --->  Supabase (pull, merge, push)
```

The split is deliberate: every rule that can be wrong lives in `src/domain/`
as a pure function with no timers, no network, no `Date.now()`. That is why the
test suite runs on bare Node with zero dependencies.

## Why movements instead of an editable quantity

A stored quantity is a fact that anybody can overwrite, and once two people
do, you have no way to tell who was right. A movement is an event: who, what,
how much, when, why. Quantity becomes `sum(qty)` - always reproducible,
always auditable, and impossible to fudge without leaving a row behind.

## Why a hybrid logical clock

Phone clocks drift, get set to the wrong timezone, or jump backwards after a
battery pull. Ordering by wall time alone loses writes. A hybrid logical clock
keeps wall time for readability and adds a counter that only moves forward, so
ordering is total even when time is not. Ties break on node id, which means
every device computes the same winner without asking a server.

## Conflicts

| Situation | Resolved by | Why |
|---|---|---|
| two edits to the same field | newer clock wins | deterministic, no server arbitration |
| edits to different fields | both survive | field-level merge, not row-level |
| delete vs edit | tombstone wins only if newer than every field | avoids zombie rows |
| exact tie | higher node id | every device agrees |
| device clock far in the future | clamped to +5 min | one bad phone cannot poison the log |

## Sync order: pull, merge, push

Pushing first can resurrect a delete another device already committed. The
outbox is also only cleared **after** the server acknowledges, and since
movement ids are client-generated primary keys, a retry after a timeout is a
no-op rather than a duplicate.

## Storage failure modes

| Failure | Handling |
|---|---|
| crash between scratch write and swap | scratch copy is read first on boot and promoted |
| quota exceeded | write stops, app switches to read-only, user is told to export |
| private browsing / storage blocked | in-memory adapter keeps the session alive |
| old schema from last season | migrate-on-read, idempotent |

## Deliberate non-goals

- No real-time subscriptions: a truck with one bar of signal does not need
  websockets. Pull on reconnect and on a timer.
- No server-side merge logic: two devices that never talk to each other must
  still agree, so the merge has to be replicable on the client.
