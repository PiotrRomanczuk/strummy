/**
 * @jest-environment node
 *
 * Runs scripts/ci/check-duplication.mjs as a child process with hand-written
 * jscpd reports (--from) and a temp baseline (--baseline), so jscpd itself is
 * never started. Lives here because jest's testMatch does not cover scripts/ci.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = join(__dirname, '..', '..', '..');
let dir: string;

// Same reason as check-changed-coverage.unit.test.ts: a pre-commit hook exports GIT_*.
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))
);

function clone(file: string, tokens: number) {
  const side = (name: string) => ({ name, start: 1, end: 20 });
  return {
    firstFile: side(`${file}-a.ts`),
    secondFile: side(`${file}-b.ts`),
    tokens,
    lines: 20,
    kind: 'exact',
  };
}

function report(clones: number, duplicatedLines: number, extra: ReturnType<typeof clone>[] = []) {
  const body = {
    duplicates: extra,
    statistics: { total: { clones, duplicatedLines, percentage: 1.5 } },
  };
  writeFileSync(join(dir, 'report.json'), JSON.stringify(body));
}

function baseline(clones: number, duplicatedLines: number) {
  const body = { clones, duplicatedLines, percentage: 1.5, measured: '2026-12-07', minTokens: 50 };
  writeFileSync(join(dir, 'baseline.json'), JSON.stringify(body));
}

function run(...args: string[]) {
  const r = spawnSync(
    'node',
    [
      'scripts/ci/check-duplication.mjs',
      '--from',
      join(dir, 'report.json'),
      '--baseline',
      join(dir, 'baseline.json'),
      ...args,
    ],
    { cwd: REPO, encoding: 'utf8', env: cleanEnv }
  );
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

const savedBaseline = () => JSON.parse(readFileSync(join(dir, 'baseline.json'), 'utf8'));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'check-duplication-'));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('check-duplication', () => {
  it('passes when clones and lines equal the baseline', () => {
    baseline(10, 200);
    report(10, 200);
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('Duplication ratchet OK');
  });

  it('fails on more clones and prints the largest one first', () => {
    baseline(10, 200);
    report(11, 200, [clone('small', 60), clone('big', 300)]);
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('big-a.ts:1-20 <-> big-b.ts:1-20 (300 tokens');
    expect(r.out.indexOf('big-a.ts')).toBeLessThan(r.out.indexOf('small-a.ts'));
  });

  it('fails on more duplicated lines with the same clone count', () => {
    baseline(10, 200);
    report(10, 201, [clone('big', 300)]);
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('over the baseline');
  });

  it('passes with fewer and says how to lock it in', () => {
    baseline(10, 200);
    report(9, 150);
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('lock it in');
  });

  it('--update-baseline lowers the baseline', () => {
    baseline(10, 200);
    report(9, 150);
    const r = run('--update-baseline');
    expect(r.code).toBe(0);
    expect(savedBaseline()).toMatchObject({ clones: 9, duplicatedLines: 150, minTokens: 50 });
  });

  it('--update-baseline refuses to raise either number', () => {
    baseline(10, 200);
    report(9, 250, [clone('big', 300)]);
    const r = run('--update-baseline');
    expect(r.code).toBe(1);
    expect(r.out).toContain('nothing written');
    expect(savedBaseline()).toMatchObject({ clones: 10, duplicatedLines: 200 });
  });

  it('--report lists every clone', () => {
    baseline(10, 200);
    report(2, 40, [clone('one', 100), clone('two', 90)]);
    const r = run('--report');
    expect(r.code).toBe(0);
    expect(r.out).toContain('one-a.ts');
    expect(r.out).toContain('two-a.ts');
  });
});
