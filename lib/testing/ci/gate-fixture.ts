/**
 * Throw-away git repo for tests of scripts/ci/check-gates.mjs: the runner, its
 * lib and the chosen gate files are copied in; the runner is executed as a
 * child process. Lives here because jest's testMatch does not cover scripts/ci.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const REPO = join(__dirname, '..', '..', '..');

// A pre-commit hook exports GIT_DIR / GIT_INDEX_FILE; inherited, they would make
// the fixture's `git add` write into the real repository's index.
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))
) as NodeJS.ProcessEnv;

export interface GateFixture {
  root: string;
  put: (rel: string, body: string) => void;
  run: (...args: string[]) => { code: number | null; out: string };
  cleanup: () => void;
}

/**
 * @param gateIds ids of the gates (scripts/ci/gates/<id>.gate.mjs) to copy in
 * @param helpers extra files from scripts/ci/gates/ that a gate imports (e.g. object-keys.mjs)
 */
export function createGateFixture(gateIds: string[], helpers: string[] = []): GateFixture {
  const root = mkdtempSync(join(tmpdir(), 'check-gates-'));
  const copy = (rel: string) => cpSync(join(REPO, rel), join(root, rel));
  copy('scripts/ci/check-gates.mjs');
  copy('scripts/ci/gates/lib.mjs');
  gateIds.forEach((id) => copy(`scripts/ci/gates/${id}.gate.mjs`));
  helpers.forEach((file) => copy(`scripts/ci/gates/${file}`));
  execFileSync('git', ['init', '-q'], { cwd: root, stdio: 'ignore', env: cleanEnv });

  const put = (rel: string, body: string) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), body);
  };

  const run = (...args: string[]) => {
    execFileSync('git', ['add', '-A'], { cwd: root, stdio: 'ignore', env: cleanEnv });
    const r = spawnSync('node', ['scripts/ci/check-gates.mjs', ...args], {
      cwd: root,
      encoding: 'utf8',
      env: cleanEnv,
    });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };

  return { root, put, run, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}
