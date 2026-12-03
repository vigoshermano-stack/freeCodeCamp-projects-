# Contributing

This repository uses **GitHub Flow** (method A): `main` is the only long-lived
branch, it is always deployable, and every change arrives as one squashed pull
request. Full rules: [`docs/pr-workflow.md`](docs/pr-workflow.md) and
[`docs/branch-protection.md`](docs/branch-protection.md).

## The five commands

```bash
git switch main && git pull --ff-only
git switch -c feat/clamp-future-clock
# ... edit ...
node tests/run.js
git commit -m "fix(conflict): keep a newer field edit over an older tombstone"
git push -u origin HEAD
```

`gh pr create --fill` then `gh pr merge --squash --auto` once CI is green.

## Branch in this repository, not a fork

Method A assumes contributors with push access: branch here, so the CI run,
the review and the merge all happen against the same repository. Fork if you
must - the checks are written to pass without secrets - but say so in the PR,
because a fork's run is a copy of the truth, not the truth.

## Branch names

`type/short-description`, kebab-case, five words maximum:
`feat/retry-budget`, `fix/newer-edit-wins`, `docs/conflict-table`.
One concern per branch. If you cannot name it in five words, it is two PRs.

## Commit and PR title format

```
fix(conflict): keep a newer field edit over an older tombstone
```

`type(scope): imperative subject`, 72 characters, no full stop. The type is one
of `feat fix docs test refactor perf chore ci build revert`.

The PR title matters more than the commits, because squash merging makes it the
permanent subject line on `main`. `scripts/check-pr-title.sh` enforces the shape;
you can run it yourself before pushing:

```bash
sh scripts/check-pr-title.sh "fix(conflict): keep a newer field edit over an older tombstone"
```

## What CI runs, and how to run it first

```bash
sh scripts/structure-guard.sh    # seconds
node tests/run.js                   # 72 cases, no install
npm ci && npm run build             # only if you touched UI or imports
```

The suite running before `npm ci` is the point of the repository: the
rules have no dependencies, so they are trustworthy on a device that
cannot reach a registry.

## What gets a PR sent back

- `Date.now()`, `fetch` or `localStorage` inside `src/domain/`
- a merge change whose test only checks `merge(a,b)`, not `merge(b,a)`
- a storage change that drops scratch-then-swap or the migrate-on-read path
- a new test file that is not imported by `tests/run.js`


## Reviews

The `.github/PULL_REQUEST_TEMPLATE.md` questions are not decoration. A UI change needs a before/after screenshot. A sync change needs the field
sequence that reproduces the bug - "two devices, offline, one counts while
the other deletes" is worth more than a paragraph.

Answer review threads rather than resolving them yourself; an open thread blocks
the merge by design.

## License

By contributing you agree your work is released under the MIT licence in
[`LICENSE`](LICENSE).
