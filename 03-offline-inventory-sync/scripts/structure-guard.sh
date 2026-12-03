#!/bin/sh
# src/ ships, tests/ proves it - and the suite must stay installable-free.
#
# Called by both CI providers (`sh scripts/structure-guard.sh`) so the rule lives
# in one place instead of drifting between two YAML files. Run it from anywhere;
# it walks up to the repo root itself.
#
# Under GitHub Flow this runs first, before `npm ci`, so a contributor gets the
# structural verdict in seconds rather than after a dependency install.

set -u

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root" || exit 1

if ! git rev-parse --git-dir >/dev/null 2>&1; then
  echo "structure-guard: not a git repository - run this from a clone" >&2
  exit 1
fi

fail=0

if [ ! -f tests/run.js ]; then
  echo "tests/run.js is the entry point CI calls - it is missing" >&2
  fail=1
fi

tests_in_src=$(find src -type f \( -name 'test_*.js' -o -name '*.test.js' -o -name '*.spec.js' \) 2>/dev/null)
if [ -n "$tests_in_src" ]; then
  echo "Tests found under src/ - they belong in tests/:" >&2
  echo "$tests_in_src" >&2
  fail=1
fi

if ! git ls-files --error-unmatch package-lock.json >/dev/null 2>&1; then
  echo "package-lock.json must be committed or npm ci cannot be reproducible" >&2
  fail=1
fi

tracked_junk=$(git ls-files | grep -E '(^|/)\.env(\.local)?$|(^|/)node_modules/|(^|/)dist/|(^|/)coverage/|(^|/)\.vite/')
if [ -n "$tracked_junk" ]; then
  echo "A secret or build output is tracked in git:" >&2
  echo "$tracked_junk" >&2
  fail=1
fi

if [ ! -f .github/PULL_REQUEST_TEMPLATE.md ]; then
  echo ".github/PULL_REQUEST_TEMPLATE.md is missing - every PR needs the same questions" >&2
  fail=1
fi

# The claim this repo makes in its README: the domain layer has no clock, no
# network, no storage. If that slips, the suite still passes on the author's
# machine and fails on a truck with no signal.
if [ -d src/domain ]; then
  impure=$(grep -rnE 'Date\.now\(\)|new Date\(\)|fetch\(|localStorage|sessionStorage' src/domain 2>/dev/null | grep -v '^src/domain/clock.js:.*//')
  if [ -n "$impure" ]; then
    echo "src/domain/ must stay pure - these lines reach for the environment:" >&2
    echo "$impure" >&2
    fail=1
  fi
fi

if [ "$fail" -ne 0 ]; then
  echo "structure-guard: failed" >&2
  exit 1
fi

echo "structure-guard: passed"
