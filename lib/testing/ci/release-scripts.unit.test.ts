import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The two scripts behind a release: what may enter `test` while it is frozen,
 * and the tag a merge into `main` gets. `gh` is a stub on PATH; git is real.
 */

const FREEZE = join(process.cwd(), 'scripts/ci/check-release-freeze.sh');
const TAG = join(process.cwd(), 'scripts/ci/release-tag.sh');

const GH_STUB = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_DIR/calls"
case "$1 $2" in
  "pr list") [ -z "$FAKE_GH_DOWN" ] || exit 1; echo "$FAKE_FROZEN" ;;
  "release create") case "$*" in *--generate-notes*) [ -z "$FAKE_NOTES_FAIL" ] || exit 1 ;; esac ;;
esac
`;

let dir: string;

const run = (script: string, env: Record<string, string>) =>
  spawnSync('bash', [script], {
    cwd: dir,
    encoding: 'utf8',
    env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, FAKE_DIR: dir, ...env },
  });
const calls = () =>
  existsSync(join(dir, 'calls')) ? readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n') : [];

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'release-scripts-'));
  writeFileSync(join(dir, 'gh'), GH_STUB);
  chmodSync(join(dir, 'gh'), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('check-release-freeze.sh', () => {
  const check = (HEAD_REF: string, env: Record<string, string> = {}) =>
    run(FREEZE, { BASE_REF: 'test', HEAD_REF, ...env });

  it('lets dev into test when no release is frozen', () => {
    expect(check('dev').status).toBe(0);
  });

  it('refuses dev while a release is frozen and names the PR', () => {
    const result = check('dev', { FAKE_FROZEN: '1190' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('#1190');
  });

  it('refuses dev when GitHub cannot be asked', () => {
    expect(check('dev', { FAKE_GH_DOWN: '1' }).status).not.toBe(0);
  });

  it.each(['fix/typo', 'hotfix/login', 'main'])('lets %s in during a freeze', (head) => {
    expect(check(head, { FAKE_FROZEN: '1190' }).status).toBe(0);
  });

  it.each(['feature/new-thing', 'chore/deps', 'development'])('always refuses %s', (head) => {
    expect(check(head).status).toBe(1);
  });

  it('ignores PRs into other branches', () => {
    expect(check('feature/new-thing', { BASE_REF: 'dev' }).status).toBe(0);
  });
});

describe('release-tag.sh', () => {
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      [
        '-c',
        'user.name=t',
        '-c',
        'user.email=t@example.com',
        '-c',
        'commit.gpgsign=false',
        ...args,
      ],
      { cwd: dir, encoding: 'utf8' }
    ).trim();
  const commit = () => {
    git('commit', '--allow-empty', '--no-verify', '-qm', 'change');
    return git('rev-parse', 'HEAD');
  };
  const release = (RELEASE_SHA: string, env: Record<string, string> = {}) =>
    run(TAG, { RELEASE_SHA, RELEASE_DATE: '2026-12-16', ...env });

  beforeEach(() => git('init', '-q'));

  it('names the release after the day and targets the pushed commit', () => {
    const sha = commit();
    expect(release(sha).status).toBe(0);
    expect(calls()).toHaveLength(1);
    expect(calls()[0]).toContain(`release create release-2026-12-16 --target ${sha}`);
    expect(calls()[0]).not.toContain('--notes-start-tag');
  });

  it('numbers later releases of the same day and lists changes since the previous one', () => {
    commit();
    git('tag', 'release-2026-12-16');
    commit();
    git('tag', 'release-2026-12-16-2');
    release(commit());
    expect(calls()[0]).toContain('release create release-2026-12-16-3 ');
    expect(calls()[0]).toContain('--notes-start-tag release-2026-12-16-2');
  });

  it('does nothing for a commit that already has a release', () => {
    const sha = commit();
    git('tag', 'release-2026-12-01');
    expect(release(sha).status).toBe(0);
    expect(calls()).toEqual([]);
  });

  it('still releases when GitHub refuses the generated notes', () => {
    expect(release(commit(), { FAKE_NOTES_FAIL: '1' }).status).toBe(0);
    expect(calls()).toHaveLength(2);
    expect(calls()[1]).toContain('--notes Production release of');
  });
});
