const results = [];
let current = "";

export function describe(name, fn) {
  const previous = current;
  current = previous ? `${previous} > ${name}` : name;
  try {
    fn();
  } finally {
    current = previous;
  }
}

export function it(name, fn) {
  const label = current ? `${current} > ${name}` : name;
  try {
    fn();
    results.push({ label, ok: true });
  } catch (error) {
    results.push({ label, ok: false, error });
  }
}

export function report() {
  let failed = 0;
  for (const r of results) {
    if (r.ok) continue;
    failed += 1;
    console.error(`FAIL  ${r.label}`);
    console.error(`      ${r.error && r.error.message}`);
  }
  const passed = results.length - failed;
  console.log(`\n${passed} passed, ${failed} failed, ${results.length} total`);
  return failed;
}

export async function itAsync(name, fn) {
  const label = current ? `${current} > ${name}` : name;
  try {
    await fn();
    results.push({ label, ok: true });
  } catch (error) {
    results.push({ label, ok: false, error });
  }
}
