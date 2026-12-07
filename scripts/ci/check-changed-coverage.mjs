#!/usr/bin/env node
// Changed backend files need >= 90% line coverage (2026-12-07, #3038).
// A global coverage threshold lets new untested code hide in the average; this
// checks only the backend files a PR adds or modifies (lib/, app/api/,
// app/actions/ and *actions.ts under app/), against the Jest json-summary.
//
//   node scripts/ci/check-changed-coverage.mjs [--base origin/dev]
//     [--summary coverage/coverage-summary.json]... [--min 90] [--json]
//
// --summary may repeat: the highest line coverage per file wins, so the RLS
// job's summary can be added later. Files tested only by *.rls.test.ts show low
// coverage in the unit summary: list them in .changed-coverage-exceptions.json
// with the reason. Exit 1: a file is below the minimum or not measured;
// exit 2: bad input (unknown base ref, missing summary, bad option).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  changedBackendFiles,
  evaluate,
  isFailure,
  loadLineCoverage,
  parseArgs,
} from './changed-coverage.lib.mjs';

const EXCEPTIONS = join(
  dirname(fileURLToPath(import.meta.url)),
  '.changed-coverage-exceptions.json'
);

function fail(message) {
  console.error(`check-changed-coverage: ${message}`);
  process.exit(2);
}

function readExceptions() {
  try {
    return JSON.parse(readFileSync(EXCEPTIONS, 'utf8')).files ?? {};
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    return fail(`cannot read ${EXCEPTIONS}: ${error.message}`);
  }
}

function printTable(rows, min) {
  const width = Math.max(...rows.map((r) => r.file.length), 4);
  console.log(`${'file'.padEnd(width)}  lines %  verdict (minimum ${min}%)`);
  for (const r of rows) {
    const pct = r.pct === null ? '-' : r.pct.toFixed(1);
    const note = r.note ? ` - ${r.note}` : '';
    console.log(`${r.file.padEnd(width)}  ${pct.padStart(7)}  ${r.verdict}${note}`);
  }
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (error) {
    return fail(error.message);
  }
  const root = process.cwd();
  let files;
  try {
    files = changedBackendFiles(opts.base, root);
  } catch {
    return fail(`cannot resolve base ref "${opts.base}" (fetch it, or pass --base)`);
  }
  if (files.length === 0) {
    console.log('no changed backend files');
    return 0;
  }
  let coverage;
  try {
    coverage = loadLineCoverage(opts.summaries, root);
  } catch (error) {
    return fail(error.message);
  }
  const rows = evaluate(files, coverage, readExceptions(), opts.min);
  const failed = rows.filter(isFailure);
  if (opts.json)
    console.log(JSON.stringify({ min: opts.min, rows, failed: failed.length }, null, 2));
  else printTable(rows, opts.min);
  if (failed.length > 0) {
    console.error(
      `\n${failed.length} changed backend file(s) below ${opts.min}% lines or not measured. ` +
        'Add tests; "not measured" means the file is untested or excluded from collectCoverageFrom. ' +
        'Covered only by an RLS suite? Add it to scripts/ci/.changed-coverage-exceptions.json with the reason.'
    );
    return 1;
  }
  return 0;
}

process.exit(main());
