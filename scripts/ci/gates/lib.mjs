// Shared helpers for the ratchet gates (scripts/ci/check-gates.mjs). Not a gate:
// the runner only loads files named *.gate.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Repo-relative paths of every tracked file, sorted. node_modules/.next never appear. */
export function trackedFiles(repoRoot) {
  const out = execFileSync('git', ['ls-files', '-z'], {
    cwd: repoRoot,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
  });
  return out.split('\0').filter(Boolean).sort();
}

export function readText(repoRoot, relPath) {
  return readFileSync(join(repoRoot, relPath), 'utf8');
}
