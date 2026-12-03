# Offline-Capable Field Data & Inventory Sync

> A stock app for places where signal is a rumour: a basement, a container yard,
the back of a van. It records every change on the device, survives a dead
battery mid-write, and merges cleanly with the other trucks when they meet.

React + Redux Toolkit on the front, Supabase behind it, and a domain layer that
is pure functions all the way down so the rules can be tested without a phone,
a server, or a network.

`techapplied` | MIT | 2026

---

## What it does

- **Records movements, not quantities.** Receive, issue, count, damage, adjust.
  On-hand is always derived, always explainable.
- **Keeps working offline.** Every action lands in a versioned local store and
  an outbox; the UI never waits on the network.
- **Merges by field, not by row.** Two people editing the same item keep their
  own changes; only true collisions resolve, and they resolve the same way on
  every device.
- **Survives crashes and full disks.** Scratch-then-swap writes, migrate-on-read,
  and a read-only fallback when storage fills up.
- **Retries safely.** Client-generated movement ids make a replayed push a
  no-op instead of a duplicate receive.

## Quick start

```bash
npm install
cp .env.example .env.local     # add your Supabase URL + anon key
npm test                       # 72 tests, no dependencies, plain Node
npm run dev                    # http://127.0.0.1:5173
```

The test suite needs nothing installed. That is the point: `node tests/run.js`
runs on a bare Node install, so CI is fast and a contributor on a locked-down
laptop can still run the rules.

```
72 passed, 0 failed, 72 total
```

Then run `supabase/schema.sql` in the Supabase SQL editor. It creates the
tables, indexes, row-level security and the `stock_on_hand` view.

## Repository structure: `src/` and `tests/`

Two folders, one rule: **`src/` is what ships, `tests/` is what proves it** —
and in this repo the arrow is enforced by physics, not convention. The test
runner imports `src/domain/*.js` directly, so anything that reaches for
`window`, `fetch` or `Date.now()` inside a rule breaks the suite immediately.

```
src/
  domain/                 pure rules - no network, no timers, no Date.now()
    clock.js              hybrid logical clock: tick, observe, compare, clamp
    conflict.js           field-level merge, tombstones, clash reporting
    inventoryReducer.js   movement rules, on-hand, validation, low stock
  store/
    persist.js            versioned storage, migrations, quota fallback
    inventorySlice.js     Redux slice + thunks wired to the domain
    store.js              configureStore, autosave subscription, sync()
  sync/
    supabaseSync.js       outbox flush, backoff, idempotency, pull-then-push
    supabaseClient.js     thin adapter over the tables
  main.jsx                mount point: node id, storage probe, provider
  App.jsx                 screen: stock, movements, new item, reorder list
  styles.css

tests/
  harness.js              describe / it / report in 40 lines
  run.js                  entry point: imports the suites, sets exit code
  test_clock.js           12 cases
  test_conflict.js        11 cases
  test_inventory.js       20 cases
  test_persist.js         11 cases
  test_sync.js            18 cases
```

`App.jsx`, `main.jsx` and `styles.css` have no test file on purpose: they are
rendering and mount code. Every rule they *call* is tested, so a rendering bug
is a layout bug, never a data-corruption bug.

### What belongs where

| Path | Belongs there | Never there |
|---|---|---|
| `src/domain/clock.js` | `tick`, `observe`, `compare`, `toStamp` | `Date.now()`, `localStorage` |
| `src/domain/conflict.js` | merge maths, tombstone rules | Redux, Supabase, `await` |
| `src/domain/inventoryReducer.js` | movement rules, `validateMovement` | HTTP, UI state |
| `src/store/persist.js` | storage keys, migrations, quota handling | business rules |
| `src/sync/supabaseSync.js` | batching, backoff, retry policy | direct `@supabase` imports (client is injected) |
| `tests/*.js` | `node:assert`, fixed clocks, fake clients | `npm install` of anything |

### Module to test map

| Module | Test file | What it pins down |
|---|---|---|
| `src/domain/clock.js` | `tests/test_clock.js` | monotonic counters, backwards clocks, tie-break order, drift clamp |
| `src/domain/conflict.js` | `tests/test_conflict.js` | field-level merge, order independence, delete-vs-edit, clash reporting |
| `src/domain/inventoryReducer.js` | `tests/test_inventory.js` | signing, count deltas, oversell, note rules, low-stock sort |
| `src/store/persist.js` | `tests/test_persist.js` | scratch recovery, v1 migration, quota failure, corrupt payloads |
| `src/sync/supabaseSync.js` | `tests/test_sync.js` | retry budget, jitter, partial acks, offline, pull-before-push |
| `src/App.jsx` | none, by design | rendering only; behaviour lives in the five modules above |

### Adding a module

1. Put the rule in `src/domain/` first. If it needs `await`, a socket or a
   clock, it is not a rule — it belongs in `store/` or `sync/`.
2. Take `now` as an argument. A function that reads the clock is a function you
   cannot test at 23:59 on a leap day.
3. Inject the client. `supabaseSync.js` accepts any object with
   `pushMovements`, which is why the tests never touch the network.
4. Add `tests/test_<name>.js` and one line in `tests/run.js`. No install step,
   no config file, no transform.

### What CI enforces

| Check | Command | Fails when |
|---|---|---|
| Structure guard | `find src -name "test_*.js"` | a test file was dropped into `src/` |
| Lockfile guard | `git ls-files package-lock.json` | `package-lock.json` is missing, so `npm ci` would be non-reproducible |
| Domain suite | `node tests/run.js` | any of the 72 cases fails — run **before** `npm ci`, proving zero dependencies |
| Build | `npm ci && npm run build` | JSX or an import breaks |

`.circleci/config.yml` and `.github/workflows/ci.yml` run those same four
steps; the CircleCI file additionally stores the `dist/` bundle as an artifact.

## The rules, and why they are shaped this way

| Rule | Implementation | Reason |
|---|---|---|
| Quantity is derived | `onHand()` sums movements | a stored number can be overwritten; a log cannot |
| Ordering is total | `compare()` on wall, counter, node id | phone clocks jump backwards |
| Field edits coexist | `mergeItem()` per field | a price fix should not die because another phone was slower |
| Deletes are stamped | tombstone `{value, clock}` | delete/edit races resolve identically everywhere |
| Ties are stable | higher node id wins | two devices must agree without a server |
| Push is idempotent | `id` is a client-generated PK | a timeout retry must not double stock |
| Retries spread out | `backoffDelay()` with jitter | forty phones retrying in lockstep flood the tower |
| Pull before push | `pullThenPush()` | pushing first can resurrect a delete |
| Oversell is blocked | `validateMovement()` | negative shelf stock is a lie, not a state |
| Big adjustments need a note | `validateMovement()` | an unexplained 900-unit swing is an audit finding |

## Documentation map

| Doc | What it covers |
|---|---|
| `docs/architecture.md` | data flow, clock reasoning, conflict table, failure modes |
| `supabase/schema.sql` | tables, RLS policies, append-only rules, on-hand view |
| `.circleci/config.yml` | structure guard, dependency-free suite, build artifact |
| `.github/PULL_REQUEST_TEMPLATE.md` | the PR checklist: gate results, determinism proof, migration note |
| `docs/pr-workflow.md` | branch naming, commit format, squash merge, worked PR body |
| `docs/branch-protection.md` | GitHub Flow settings: squash-only, required checks, `gh api` commands |
| `CONTRIBUTING.md` | the five-command version of the same rules |
| `scripts/structure-guard.sh` | the gate both CIs call, `npm ci` never required |
| `docs/images/github-submission-flow.png` | the 7-step submission flow below |

---

## Publishing this on GitHub: the 7-step flow

![Practice submission via GitHub.com](docs/images/github-submission-flow.png)

The infographic above is the flow this repository is built for. The table maps
every card and every control in it to a concrete action for *this* project.

| # | Card | Controls on the card | What it does | For this repo |
|---|---|---|---|---|
| 1 | **Create or Fork Repository** | `New repository`, `Import`, `Templates`; **Repository name**; `Public` / `Private`; `Create repository` | Bootstraps the remote and sets who can see it | Create `offline-inventory-sync`, **Public**, no starter README |
| 2 | **Clone Repository** | `Code` button, HTTPS / SSH tabs, copy icon, `git clone <url>` | Brings the history onto your machine | `git clone https://github.com/<you>/offline-inventory-sync.git` |
| 3 | **Make Changes** | file tree, `Edit` pencil, `Add file`, `Upload files`, `Create new file` | Where the actual work happens | Edit `src/domain/conflict.js`, add a test in `tests/` |
| 4 | **Commit Changes** | commit message box, extended description, `Commit changes` / `Commit directly to main` vs `Create a new branch` | Records intent; a message is documentation that never rots | `feat: clamp future clock drift` + body explaining the poisoned-log case |
| 5 | **Push Changes** | `git add .`, `git commit -m`, `git push origin <branch>` | Sends local commits to the remote | `git push origin feat/clock-drift` |
| 6 | **Create Pull Request** | `New pull request`; `base: main` / `compare: feat/...`; title + description | Makes the reviewed range explicit | Open the PR from `feat/clock-drift` into `main` |
| 7 | **Review and Merge** | `Files changed`, line comments, `Approve`, `Merge pull request`, `Confirm merge`, `Delete branch` | The quality gate; CI runs on the PR | CI must show `72 passed` before merge |

### The three roles, and where they show up here

| Role | Card motto | In this repository |
|---|---|---|
| **Technical Writer** | *Clear Documentation Empowers People* | `README.md` explains the *why* behind each rule; `docs/architecture.md` carries the conflict and failure tables |
| **Sysadmin** | *Reliable Systems Keep Running* | `src/store/persist.js` (scratch-then-swap, quota fallback), `supabase/schema.sql` (RLS, append-only rules) |
| **Cloud Engineer** | *Scalable Solutions Power Possibilities* | `src/sync/supabaseSync.js` (batching, jittered backoff, idempotent push, pull-then-push) |

### A real first PR, start to finish

```bash
# 1. create the repo on GitHub first (card 1), then:
git clone https://github.com/<you>/offline-inventory-sync.git
cd offline-inventory-sync

# 2. branch before you type (cards 3-4)
git switch -c feat/clock-drift
# edit src/domain/clock.js, add a case to tests/test_clock.js

node tests/run.js            # must stay green locally

git add src/domain/clock.js tests/test_clock.js
git commit -m "feat: clamp future clock drift" \
  -m "A device with a wrong clock could push stamps years ahead,\n     which then wins every merge forever. Clamp to now + 5 minutes."

# 3. push and open the PR (cards 5-6)
git push -u origin feat/clock-drift
# GitHub prints the compare link; open it, set base: main, describe the change

# 4. review, CI green, merge, delete the branch (card 7)
```

### The PR this repository expects

**GitHub Flow, method A:** `main` is the only long-lived branch and it is always
shippable; every change arrives as one squashed PR, enforced by branch
protection rather than habit.

`.github/PULL_REQUEST_TEMPLATE.md` requires a determinism proof for anything
touching `src/domain/`: merge in both directions, same rows out.
`docs/pr-workflow.md` covers branch naming, the "suite runs before `npm ci`"
gate, and a worked PR body; `docs/branch-protection.md` holds the settings and
the five required checks (the two `domain-tests` names included), and
`CONTRIBUTING.md` is the five-command version.

## Field notes that cost real inventory

- **A phone at 3% battery during a write.** The scratch key is what saves the
  count; without it the live document is truncated and unparseable.
- **Two trucks, one shelf, no signal.** Field-level merge keeps the price fix
  and the count. Row-level would have dropped one silently.
- **A retried push after a timeout.** Without client ids this doubles stock and
  nobody notices until the audit.
- **A device clock set a year ahead.** `clampDrift()` exists because that phone
  would otherwise win every future merge.
- **Storage full at 4 p.m. on a Friday.** The app goes read-only and says so;
  silent write failures are worse than a visible error.

## License

MIT (c) 2026 techapplied.
