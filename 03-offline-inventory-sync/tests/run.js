// Dependency-free test runner.
//
// No Jest, no Vitest, no build step: `npm test` runs on a bare Node install,
// which is the whole point for a project about working without infrastructure.

import { report } from "./harness.js";

const suites = [
  "./test_clock.js",
  "./test_conflict.js",
  "./test_inventory.js",
  "./test_persist.js",
  "./test_sync.js",
];

for (const suite of suites) {
  await import(suite);
}

const failed = report();
process.exitCode = failed === 0 ? 0 : 1;
