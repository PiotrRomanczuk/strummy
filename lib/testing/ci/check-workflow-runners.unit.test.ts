/**
 * @jest-environment node
 *
 * Runs scripts/ci/check-workflow-runners.mjs as a child process against a
 * throw-away workflows directory, the way CI runs it against .github/workflows.
 * Lives here because jest's testMatch does not cover scripts/ci.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = join(__dirname, '..', '..', '..');
const SCRIPT = join(REPO, 'scripts/ci/check-workflow-runners.mjs');
let dir: string;

/** A workflow file whose jobs are given as `name: runs-on value` lines. */
function workflow(file: string, jobs: Record<string, string>) {
  const body = Object.entries(jobs)
    .map(([name, runsOn]) => `  ${name}:\n    runs-on: ${runsOn}\n    steps:\n      - run: true\n`)
    .join('');
  writeFileSync(join(dir, file), `name: t\non: push\njobs:\n${body}`);
}

function run(target = dir) {
  const r = spawnSync('node', [SCRIPT, target], { encoding: 'utf8' });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'workflow-runners-'));
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('check-workflow-runners', () => {
  it('passes the free hosted Linux runners, quoted or not', () => {
    workflow('ci.yml', {
      a: 'ubuntu-latest',
      b: "'ubuntu-24.04'",
      c: '"ubuntu-22.04"',
      d: 'ubuntu-26.04',
    });
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('OK: 4 runs-on values in 1 workflow files');
  });

  it('fails the arm, larger and GPU variants of the free labels', () => {
    workflow('ci.yml', {
      arm: 'ubuntu-26.04-arm',
      arm24: 'ubuntu-24.04-arm',
      cores: 'ubuntu-26.04-16-cores',
      gpu: 'gpu-t4-4-core',
    });
    const r = run();
    expect(r.code).toBe(1);
    for (const job of ['arm', 'arm24', 'cores', 'gpu']) expect(r.out).toContain(`job "${job}"`);
  });

  it('fails a larger runner and names the file, the job and the value', () => {
    workflow('ci.yml', { gates: 'ubuntu-latest', build: 'ubuntu-latest-8-cores' });
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('ci.yml: job "build": runs-on: ubuntu-latest-8-cores');
    expect(r.out).toContain('billed even on public repositories');
    expect(r.out).not.toContain('job "gates"');
  });

  it('fails an expression, macOS, Windows and a runner group', () => {
    workflow('matrix.yml', {
      expr: '${{ matrix.os }}',
      mac: 'macos-latest',
      win: 'windows-latest',
      group: '{ group: big-runners }',
    });
    const r = run();
    expect(r.code).toBe(1);
    for (const job of ['expr', 'mac', 'win', 'group']) expect(r.out).toContain(`job "${job}"`);
  });

  it('fails a block-form runner group object', () => {
    writeFileSync(
      join(dir, 'group.yml'),
      'jobs:\n  big:\n    runs-on:\n      group: larger-runners\n      labels: ubuntu-latest\n'
    );
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('job "big": runs-on: group: larger-runners');
  });

  it('passes a self-hosted label set, as a flow or a block list', () => {
    workflow('e2e.yml', { flow: '[self-hosted, e2e]' });
    writeFileSync(
      join(dir, 'light.yaml'),
      'jobs:\n  block:\n    runs-on:\n      - self-hosted\n      - e2e-light\n'
    );
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('OK: 2 runs-on values in 2 workflow files');
  });

  it('ignores a commented-out runs-on and a run block that mentions one', () => {
    writeFileSync(
      join(dir, 'ci.yml'),
      [
        'jobs:',
        '  gates:',
        '    # runs-on: macos-latest',
        '    runs-on: ubuntu-latest # free on a public repo',
        '    steps:',
        '      - run: |',
        '          echo "runs-on: windows-latest"',
        '          runs-on: macos-latest',
        '      - if: >-',
        '          contains(github.ref, "runs-on: macos-13")',
        '        run: true',
        '',
      ].join('\n')
    );
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('OK: 1 runs-on values in 1 workflow files');
  });

  it("passes the repository's own workflows", () => {
    const r = run(join(REPO, '.github/workflows'));
    expect(r.code).toBe(0);
  });
});
