/**
 * @jest-environment node
 *
 * Runs scripts/ci/check-changed-coverage.mjs as a child process against a
 * throw-away git repo with two branches. Lives here because jest's testMatch
 * does not cover scripts/ci.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const REPO = join(__dirname, '..', '..', '..');
let root: string;

// A pre-commit hook exports GIT_DIR / GIT_INDEX_FILE; inherited, they would make
// the fixture's git calls write into the real repository.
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

function summary(lines: Record<string, number>, name = 'coverage/coverage-summary.json') {
  const body: Record<string, unknown> = { total: { lines: { pct: 50 } } };
  for (const [file, pct] of Object.entries(lines)) body[join(root, file)] = { lines: { pct } };
  put(name, JSON.stringify(body));
}

function run(...args: string[]) {
  const r = spawnSync('node', ['scripts/ci/check-changed-coverage.mjs', ...args], {
    cwd: root,
    encoding: 'utf8',
    env: cleanEnv,
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

function commitChange(files: Record<string, string>) {
  git('checkout', '-q', '-b', 'feature');
  for (const [rel, body] of Object.entries(files)) put(rel, body);
  git('add', '-A');
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'change');
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'check-changed-coverage-'));
  for (const f of ['check-changed-coverage.mjs', 'changed-coverage.lib.mjs']) {
    cpSync(join(REPO, 'scripts/ci', f), join(root, 'scripts/ci', f));
  }
  put('scripts/ci/.changed-coverage-exceptions.json', '{ "files": {} }');
  put('README.md', 'base\n');
  git('init', '-q', '-b', 'base');
  git('add', '-A');
  git('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'base');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('check-changed-coverage', () => {
  it('passes a changed lib file at 95%', () => {
    commitChange({ 'lib/a.ts': 'export const a = 1;\n' });
    summary({ 'lib/a.ts': 95 });
    const r = run('--base', 'base');
    expect(r.code).toBe(0);
    expect(r.out).toContain('lib/a.ts');
  });

  it('fails and names a file at 60%', () => {
    commitChange({ 'lib/a.ts': 'export const a = 1;\n' });
    summary({ 'lib/a.ts': 60 });
    const r = run('--base', 'base');
    expect(r.code).toBe(1);
    expect(r.out).toContain('lib/a.ts');
    expect(r.out).toContain('fail');
  });

  it('fails a file missing from the summary as not measured', () => {
    commitChange({ 'lib/x.ts': 'export const x = 1;\n' });
    summary({ 'lib/other.ts': 100 });
    const r = run('--base', 'base');
    expect(r.code).toBe(1);
    expect(r.out).toContain('not measured');
  });

  it('ignores files jest does not measure (app/api routes, named types.ts)', () => {
    commitChange({
      'app/api/x/route.ts': 'export const x = 1;\n',
      'lib/ai/registry/types.ts': 'export type T = 1;\n',
    });
    summary({});
    const r = run('--base', 'base');
    expect(r.code).toBe(0);
    expect(r.out).toContain('no changed backend files');
  });

  it('passes a listed exception and prints its reason', () => {
    commitChange({ 'app/actions/billing.ts': 'export const b = 1;\n' });
    summary({ 'app/actions/billing.ts': 10 });
    put(
      'scripts/ci/.changed-coverage-exceptions.json',
      JSON.stringify({ files: { 'app/actions/billing.ts': 'covered by billing.rls.test.ts' } })
    );
    const r = run('--base', 'base');
    expect(r.code).toBe(0);
    expect(r.out).toContain('covered by billing.rls.test.ts');
  });

  it('ignores components and test files', () => {
    commitChange({
      'components/x.tsx': 'export const X = 1;\n',
      'lib/a.test.ts': 'it("x", () => {});\n',
    });
    summary({});
    const r = run('--base', 'base');
    expect(r.code).toBe(0);
    expect(r.out).toContain('no changed backend files');
  });

  it('takes the highest coverage across several summaries', () => {
    commitChange({ 'lib/a.ts': 'export const a = 1;\n' });
    summary({ 'lib/a.ts': 20 }, 'unit.json');
    summary({ 'lib/a.ts': 97 }, 'rls.json');
    const r = run('--base', 'base', '--summary', 'unit.json', '--summary', 'rls.json');
    expect(r.code).toBe(0);
  });

  it('exits 2 for an unknown base ref', () => {
    commitChange({ 'lib/a.ts': 'export const a = 1;\n' });
    summary({ 'lib/a.ts': 100 });
    const r = run('--base', 'no-such-ref');
    expect(r.code).toBe(2);
    expect(r.out).toContain('no-such-ref');
  });
});
