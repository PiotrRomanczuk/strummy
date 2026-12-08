// Helpers for check-changed-coverage.mjs (2026-12-07, #3038). Node built-ins only.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative } from 'node:path';

// Only what jest.config.ts collectCoverageFrom measures: a file outside it can never
// reach the summary, so requiring coverage of it would fail every PR that touches it.
const BACKEND_ROOTS = ['lib/', 'app/actions/'];
const NOT_MEASURED = 'not measured';

/** True for backend source files that the changed-files coverage rule applies to. */
export function isBackendFile(file) {
  if (!/\.tsx?$/.test(file)) return false;
  if (!BACKEND_ROOTS.some((p) => file.startsWith(p))) return false;
  const base = file.slice(file.lastIndexOf('/') + 1);
  const excluded =
    /\.(test|spec)\./.test(base) ||
    /(^|\/)(__tests__|__mocks__)\//.test(file) ||
    file.startsWith('lib/testing/') ||
    file.startsWith('types/') ||
    /\.d\.ts$/.test(base) ||
    /\.(types|constants)\.ts$/.test(base) ||
    base === 'types.ts' ||
    base === 'index.ts' ||
    base === 'database.types.ts';
  return !excluded;
}

export function parseArgs(argv) {
  const opts = { base: 'origin/dev', summaries: [], min: 90, json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--base') opts.base = argv[++i];
    else if (arg === '--summary') opts.summaries.push(argv[++i]);
    else if (arg === '--min') opts.min = Number(argv[++i]);
    else if (arg === '--json') opts.json = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  if (opts.summaries.length === 0) opts.summaries.push('coverage/coverage-summary.json');
  if (!Number.isFinite(opts.min)) throw new Error('--min needs a number');
  return opts;
}

const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' });

/** Changed (added/modified) backend files between base and HEAD; throws if base is unknown. */
export function changedBackendFiles(base, cwd) {
  git(['rev-parse', '--verify', '--quiet', `${base}^{commit}`], cwd);
  const out = git(['diff', '--name-only', '--diff-filter=AMR', `${base}...HEAD`], cwd);
  return out.split('\n').filter(Boolean).filter(isBackendFile);
}

/** Highest line coverage per repo-relative file across summaries; absent files are not in the map. */
export function loadLineCoverage(paths, root) {
  const best = new Map();
  for (const path of paths) {
    if (!existsSync(path)) throw new Error(`coverage summary not found: ${path}`);
    const summary = JSON.parse(readFileSync(path, 'utf8'));
    for (const [key, value] of Object.entries(summary)) {
      if (key === 'total') continue;
      const rel = isAbsolute(key) ? relative(root, key) : key;
      const pct = value.lines.pct;
      if (!best.has(rel) || pct > best.get(rel)) best.set(rel, pct);
    }
  }
  return best;
}

/** Look a file up, falling back to a path-suffix match when the summary came from another checkout. */
function lookup(coverage, file) {
  if (coverage.has(file)) return coverage.get(file);
  let found;
  for (const [key, pct] of coverage) {
    if (key.endsWith(`/${file}`) && (found === undefined || pct > found)) found = pct;
  }
  return found;
}

export function evaluate(files, coverage, exceptions, min) {
  return files.map((file) => {
    const pct = lookup(coverage, file);
    const reason = exceptions[file];
    const passes = pct !== undefined && pct >= min;
    if (reason !== undefined) {
      const stale = passes ? ' (now meets the minimum: remove this exception)' : '';
      return { file, pct: pct ?? null, verdict: 'exception', note: `${reason}${stale}` };
    }
    if (pct === undefined) return { file, pct: null, verdict: NOT_MEASURED, note: '' };
    return { file, pct, verdict: passes ? 'ok' : 'fail', note: '' };
  });
}

export const isFailure = (row) => row.verdict === 'fail' || row.verdict === NOT_MEASURED;
