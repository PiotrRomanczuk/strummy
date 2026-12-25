#!/usr/bin/env node
// Ratchet gates (scripts/ci/README.md). Each scripts/ci/gates/*.gate.mjs counts
// violations of one rule; its baseline lives next to it in <id>.baseline.json as
// { count, items }. CI fails when a gate has MORE violations than its baseline.
//
//   node scripts/ci/check-gates.mjs                      # check all gates (CI)
//   node scripts/ci/check-gates.mjs --gate supabase-mock # one gate
//   node scripts/ci/check-gates.mjs --json               # machine-readable
//   node scripts/ci/check-gates.mjs --update-baseline    # lower (or create) baselines
//
// --update-baseline only ever LOWERS a count (or creates a missing baseline);
// raising one is a hand edit of the JSON that a reviewer has to accept.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const gatesDir = join(here, 'gates');
const repoRoot = resolve(here, '..', '..');
const args = process.argv.slice(2);
const isUpdate = args.includes('--update-baseline');
const isJson = args.includes('--json');
const only = args.includes('--gate') ? args[args.indexOf('--gate') + 1] : null;

async function loadGates() {
  const files = readdirSync(gatesDir)
    .filter((f) => f.endsWith('.gate.mjs'))
    .sort();
  const gates = [];
  for (const file of files) {
    gates.push((await import(pathToFileURL(join(gatesDir, file)).href)).default);
  }
  return only ? gates.filter((g) => g.id === only) : gates;
}

function readBaseline(id) {
  const file = join(gatesDir, `${id}.baseline.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

function writeBaseline(id, items) {
  const body = { count: items.length, items };
  writeFileSync(join(gatesDir, `${id}.baseline.json`), `${JSON.stringify(body, null, 2)}\n`);
}

async function evaluate(gate) {
  const items = [...(await gate.collect(repoRoot))].sort();
  const baseline = readBaseline(gate.id);
  const known = new Set(baseline?.items ?? []);
  return {
    gate,
    items,
    baseline: baseline?.count ?? null,
    added: items.filter((item) => !known.has(item)),
    isOver: baseline !== null && items.length > baseline.count,
  };
}

function report(r) {
  const { gate, items, baseline } = r;
  if (r.isOver) {
    console.error(`FAIL ${gate.id}: ${baseline} -> ${items.length} (${gate.title})`);
    for (const item of r.added) console.error(`  new: ${item}`);
    console.error(`  why: ${gate.why}`);
  } else if (baseline === null) {
    if (isUpdate) return console.log(`new  ${gate.id}: no baseline yet, ${items.length} found`);
    console.error(`FAIL ${gate.id}: no baseline, create it with --update-baseline`);
  } else {
    console.log(`ok   ${gate.id}: ${baseline} -> ${items.length}`);
    if (items.length < baseline) {
      console.log(
        '  fewer than the baseline, lock it in: npm run check:gates -- --update-baseline'
      );
    }
  }
}

function applyUpdate(r) {
  if (r.isOver) {
    console.error(
      `  ${r.gate.id}: not updated. A raise is a hand edit of the baseline that a reviewer must accept.`
    );
    return;
  }
  writeBaseline(r.gate.id, r.items);
  console.log(`  ${r.gate.id}: baseline written (${r.items.length}).`);
}

async function main() {
  const gates = await loadGates();
  if (gates.length === 0) {
    console.error(only ? `No gate with id "${only}".` : 'No gates found.');
    process.exit(1);
  }
  const results = [];
  for (const gate of gates) results.push(await evaluate(gate));
  const failed = results.some((r) => r.isOver || (r.baseline === null && !isUpdate));
  if (isJson) {
    const rows = results.map((r) => ({
      id: r.gate.id,
      baseline: r.baseline,
      current: r.items.length,
      added: r.added,
    }));
    console.log(JSON.stringify({ ok: !failed, gates: rows }, null, 2));
  } else {
    results.forEach(report);
  }
  if (isUpdate) results.forEach(applyUpdate);
  if (failed) process.exit(1);
}

await main();
