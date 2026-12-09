#!/usr/bin/env node
// Duplicate-code ratchet (OpenProject #3040). jscpd (.jscpd.json) finds clones
// of >= 50 tokens in app/ components/ lib/ hooks/; the committed baseline holds
// the clone count and the duplicated lines. CI fails when EITHER number grows.
// Fewer is fine — lower the baseline so the gain is locked in.
//
//   node scripts/ci/check-duplication.mjs                     # check (CI)
//   node scripts/ci/check-duplication.mjs --update-baseline   # lower it
//   node scripts/ci/check-duplication.mjs --report            # every clone
//   node scripts/ci/check-duplication.mjs --json              # machine output
//   node scripts/ci/check-duplication.mjs --from report.json  # no jscpd run
//   node scripts/ci/check-duplication.mjs --baseline other.json
//
// --update-baseline only ever LOWERS: it refuses while a number is over the
// baseline. Raising one is a deliberate, reviewed hand edit of the JSON.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const valueOf = (flag) => (has(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
const BASELINE = valueOf('--baseline') ?? join(ROOT, 'scripts/ci/.jscpd-baseline.json');
const REPORT = join(ROOT, '.jscpd-report/jscpd-report.json');
const TOP = 15;

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const rel = (name) => (name.startsWith('/') ? relative(ROOT, name) : name);

function runJscpd() {
  rmSync(REPORT, { force: true });
  const bin = join(ROOT, 'node_modules/.bin/jscpd');
  const args = ['--no-tips', '--absolute', '--silent'];
  const run = spawnSync(bin, args, { cwd: ROOT, encoding: 'utf8' });
  if (run.status !== 0 || !existsSync(REPORT)) {
    console.error(`jscpd failed (exit ${run.status}): ${run.stderr || run.stdout || run.error}`);
    process.exit(2);
  }
  return REPORT;
}

function measure(report) {
  const total = report.statistics.total;
  const clones = [...report.duplicates].sort((a, b) => b.tokens - a.tokens);
  return {
    clones: total.clones,
    duplicatedLines: total.duplicatedLines,
    percentage: Number(total.percentage.toFixed(2)),
    list: clones,
  };
}

function describe(clone) {
  const side = (f) => `${rel(f.name)}:${f.start}-${f.end}`;
  return `${side(clone.firstFile)} <-> ${side(clone.secondFile)} (${clone.tokens} tokens, ${clone.lines} lines)`;
}

function printClones(list, count) {
  for (const clone of list.slice(0, count)) console.log(`  ${describe(clone)}`);
}

function writeBaseline(now) {
  const minTokens = readJson(join(ROOT, '.jscpd.json')).minTokens;
  const body = {
    clones: now.clones,
    duplicatedLines: now.duplicatedLines,
    percentage: now.percentage,
    measured: new Date().toISOString().slice(0, 10),
    minTokens,
  };
  writeFileSync(BASELINE, `${JSON.stringify(body, null, 2)}\n`);
}

function checkMinTokens(baseline) {
  if (has('--from')) return;
  const configured = readJson(join(ROOT, '.jscpd.json')).minTokens;
  if (configured === baseline.minTokens) return;
  console.error(
    `.jscpd.json minTokens ${configured} != baseline ${baseline.minTokens}: a changed threshold needs a new baseline (hand edit).`
  );
  process.exit(1);
}

function main() {
  const now = measure(readJson(valueOf('--from') ?? runJscpd()));
  const baseline = existsSync(BASELINE) ? readJson(BASELINE) : null;
  const summary = `${now.clones} clones, ${now.duplicatedLines} duplicated lines (${now.percentage}%)`;
  if (has('--report')) {
    console.log(`${summary}; every clone, largest first:`);
    printClones(now.list, now.list.length);
    return;
  }
  if (baseline === null) {
    if (!has('--update-baseline')) {
      console.error(`No baseline at ${BASELINE} — create it with --update-baseline.`);
      process.exit(1);
    }
    writeBaseline(now);
    console.log(`Wrote a new baseline: ${summary}.`);
    return;
  }
  checkMinTokens(baseline);
  const isOver = now.clones > baseline.clones || now.duplicatedLines > baseline.duplicatedLines;
  const isUnder = now.clones < baseline.clones || now.duplicatedLines < baseline.duplicatedLines;
  if (has('--json')) {
    const { clones, duplicatedLines, percentage } = now;
    console.log(JSON.stringify({ clones, duplicatedLines, percentage, baseline, isOver }));
    process.exit(isOver ? 1 : 0);
  }
  if (isOver) {
    console.error(
      `Duplicate code over the baseline: ${summary}; baseline ${baseline.clones} clones, ${baseline.duplicatedLines} lines.`
    );
    console.error(`The ${TOP} largest clones now:`);
    printClones(now.list, TOP);
    console.error('Run `npm run check:duplication -- --report` for the full list.');
    if (has('--update-baseline')) console.error('--update-baseline only lowers; nothing written.');
    process.exit(1);
  }
  if (has('--update-baseline')) {
    writeBaseline(now);
    console.log(
      `Baseline lowered to ${summary} (was ${baseline.clones} clones, ${baseline.duplicatedLines} lines).`
    );
    return;
  }
  if (isUnder)
    console.log(
      'Less duplication than the baseline — lock it in:\n  npm run check:duplication -- --update-baseline'
    );
  console.log(
    `Duplication ratchet OK: ${summary}, baseline ${baseline.clones} clones / ${baseline.duplicatedLines} lines.`
  );
}

main();
