/**
 * @jest-environment node
 *
 * Runs scripts/ci/check-gates.mjs as a child process against a throw-away git
 * repo. Lives here because jest's testMatch does not cover scripts/ci.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const REPO = join(__dirname, '..', '..', '..');
const mockOf = (spec: string) => `jest.mock('${spec}');\n`;
let root: string;

// A pre-commit hook exports GIT_DIR / GIT_INDEX_FILE; inherited, they would make
// the fixture's `git add` write into the real repository's index.
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))
);

function git(...args: string[]) {
  execFileSync('git', args, { cwd: root, stdio: 'ignore', env: cleanEnv });
}

function put(rel: string, body: string) {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), body);
}

function run(...args: string[]) {
  git('add', '-A');
  const r = spawnSync('node', ['scripts/ci/check-gates.mjs', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: cleanEnv,
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'check-gates-'));
  cpSync(join(REPO, 'scripts/ci/check-gates.mjs'), join(root, 'scripts/ci/check-gates.mjs'));
  cpSync(join(REPO, 'scripts/ci/gates/lib.mjs'), join(root, 'scripts/ci/gates/lib.mjs'));
  cpSync(
    join(REPO, 'scripts/ci/gates/supabase-mock.gate.mjs'),
    join(root, 'scripts/ci/gates/supabase-mock.gate.mjs')
  );
  git('init', '-q');
  put('lib/a/a.test.ts', mockOf('@/lib/supabase/server'));
  put('lib/b/b.test.ts', "import x from 'y';\n");
  expect(run('--update-baseline').code).toBe(0);
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('check-gates supabase-mock', () => {
  it('passes when the count equals the baseline', () => {
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('supabase-mock: 1 -> 1');
  });

  it('fails and names a new test file that mocks the Supabase client', () => {
    put('lib/c/new.test.tsx', mockOf('@/lib/supabase/client'));
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 2');
    expect(r.out).toContain('new: lib/c/new.test.tsx');
  });

  it('detects a relative path that resolves into lib/supabase', () => {
    put('app/x/__tests__/rel.test.ts', mockOf('../../../lib/supabase/server'));
    put('lib/services/in-lib.spec.ts', mockOf('../supabase/client'));
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 3');
    expect(r.out).toContain('new: app/x/__tests__/rel.test.ts');
    expect(r.out).toContain('new: lib/services/in-lib.spec.ts');
  });

  it('does not count look-alike or unrelated mocks', () => {
    put('lib/d/foo.test.ts', mockOf('@/lib/supabase-foo'));
    put('lib/d/bar.test.ts', mockOf('@/lib/logger'));
    put('components/e/rel.test.ts', mockOf('../supabase/client'));
    expect(run().code).toBe(0);
  });

  it('counts one entry per file even with several mock calls', () => {
    put('lib/a/a.test.ts', mockOf('@/lib/supabase') + mockOf('@/lib/supabase/server'));
    expect(run('--json').out).toContain('"current": 1');
  });

  it('--update-baseline lowers the baseline but refuses to raise it', () => {
    put('lib/a/a.test.ts', "import x from 'y';\n");
    expect(run().out).toContain('lock it in');
    expect(run('--update-baseline').code).toBe(0);
    expect(run().out).toContain('supabase-mock: 0 -> 0');

    put('lib/f/again.test.ts', mockOf('@/lib/supabase/server'));
    const raise = run('--update-baseline');
    expect(raise.code).toBe(1);
    expect(raise.out).toContain('not updated');
    expect(run().code).toBe(1);
  });
});
