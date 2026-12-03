# Pull request workflow

**Method A: GitHub Flow.** `main` is the only long-lived branch, it is always
deployable, and every change lands as one squashed pull request. The branch is
the unit of review; the merge is the deployment.

```
main ──●────────●────────●────────●──►   one commit per PR, always deployable
        \      /        /        /
         ●─●─●  feat/…  ●─●─●  fix/…
           PR  (checks)   PR  (squash + delete)
```

Three documents make this real, in order of authority:

| File | Role |
|---|---|
| `docs/branch-protection.md` | the `gh api` commands that enforce it; required checks |
| this file | the day-to-day: naming, commits, review, merge, release |
| `CONTRIBUTING.md` | the same rules for someone who just cloned |

Branch lifetime is measured in hours, not days. A branch that lives a week has
drifted from `main` far enough that a squash hides the conflict instead of
resolving it.

## 1. Branch

```bash
git switch -c fix/conflict-newer-edit-wins
```

Prefixes: `feat/`, `fix/`, `docs/`, `test/`, `refactor/`, `chore/`.
Kebab-case, five words maximum. Name the scenario, not the file.

## 2. Commit

```
fix(conflict): keep a newer field edit over an older tombstone

A delete stamped 10:00 beat a count stamped 10:05, so the item stayed buried on
every device that merged after the count. The tombstone now only wins if it is
newer than every surviving field.
```

Subject: `type(scope): imperative`, 72 characters.
Scopes: `clock`, `conflict`, `inventory`, `persist`, `sync`, `ui`.

Body: the field sequence that reproduces the bug. "Two devices, offline, one
counts while the other deletes" is worth more than a paragraph of prose.

## 3. Open the PR early

Draft it as soon as the merge rule is decided. A reviewer who disagrees with the
*rule* should say so while it is still three lines of pseudo-code.

## 4. Gates

| Gate | Where | Command | Fails when |
|---|---|---|---|
| Title | Actions `pr-title` | `sh scripts/check-pr-title.sh` | the squashed subject would be unreadable in `git log` |
| Structure / purity guard | both, `structure-guard` | `sh scripts/structure-guard.sh` | a test lands in `src/`, the lockfile is missing, or `src/domain/` reaches for `Date.now` / `fetch` / `localStorage` |
| Domain suite | both, **before `npm ci`**, `domain-tests` | `node tests/run.js` | any of the 72 cases fails |
| Build | both, after install, `build` | `npm run build` | JSX or an import breaks |

`domain-tests` is a matrix on Node 18 and 20, which is why the required checks
are written `domain-tests (18)` and `domain-tests (20)` — see
[`branch-protection.md`](branch-protection.md).

The suite running before any install is not a stunt: it is the proof that the
rules have no dependencies, which is what lets you trust them on a device with
no network to fetch a package.

## 5. Review

- Reviewer reads the failing scenario first (in the PR body), then the diff.
- Any new `await` inside `src/domain/` is a design error, not a style question.
- Any merge change needs the mirrored assertion: `merge(a,b)` and `merge(b,a)`
  must produce identical rows. If the test only checks one direction, ask for
  the mirror.
- UI changes: screenshot in the description, both online and offline badge.

## 6. Merge

**Squash and merge**, delete the branch. One PR is one revertable commit, which
matters because a bad merge rule is what corrupts data quietly.

Merge with the button, or skip the second click:

```bash
gh pr merge --squash --auto
```

`--auto` waits for the required checks and merges without you watching the tab.
If the base moved on, GitHub asks for the branch to be updated first; that is
`strict` doing its job, not an error.

### Tag the release, not the branch

`main` has no version of its own, so a tag is the only thing that says "this
exact tree shipped":

```bash
git switch main && git pull --ff-only
git tag -a v0.1.0 -m "sync: 72 cases, field-level merge on both directions"
git push origin v0.1.0
```

Tags are cheap and they answer the only question that matters three months
later: which commit is on the device?

## 7. After merge

```bash
git switch main && git pull --ff-only && node tests/run.js
```

Run the suite once on `main` after pulling. A green PR plus a red `main` means
the squash dropped something.

## Sizing

| Changed lines | Verdict |
|---|---|
| under 200 | ideal |
| 200 to 400 | acceptable if one concern |
| over 400 | split: rule first, then storage, then UI |

## Worked example

```
feat(clock): clamp a device clock that is far in the future

A phone with a clock set to 2027 pushed stamps that won every merge forever,
including for items it never touched. observe() now clamps to now + 5 minutes
and flags the stamp, so the log stays usable.

Verified:
- node tests/run.js -> 74 passed (2 new: future clock clamped, normal clock untouched)
- both merge directions produce identical rows for the clamped stamp

Risk: domain only. Worst case is a legitimate stamp being clamped, which
requires a device clock five minutes ahead of the receiving device.
Rollback: single revert. Stamps already written stay as they are — the clamp
is applied on ingest, not retroactively.
```
