/**
 * @jest-environment node
 *
 * The limit on pending migrations. It is there for a backlog nobody expects
 * (bookkeeping behind the real schema), not for a release, which brings weeks of
 * files in one push. The script runs as it is, in a checkout like CI's (newest
 * commit only); `docker`, its way to the database, is a stand-in.
 */
import { execFileSync, spawnSync } from 'child_process';
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';

const SCRIPT = join(__dirname, 'migrate-db.sh');

/** Answers that the container runs and nothing is recorded; notes every file it is given. */
const FAKE_DOCKER = `#!/usr/bin/env bash
case "$*" in
  inspect*) echo true ;;
  *"from strummy_ops.applied_migrations"*) ;;
  *"insert into strummy_ops.applied_migrations"*) echo recorded >> "$FAKE_LOG" ;;
  *pg_dump*) echo dump ;;
  *) cat > /dev/null ;;
esac
`;

let dir: string;
let origin: string;

function git(cwd: string, ...args: string[]): string {
  const identity = ['-c', 'user.name=t', '-c', 'user.email=t@example.com'];
  const plain = ['-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null'];
  return execFileSync('git', [...identity, ...plain, ...args], { cwd, encoding: 'utf8' }).trim();
}

/** Commits `count` new migration files (versions start with 2, like a date) and returns the commit. */
function pushFiles(count: number, firstVersion: number): string {
  for (let i = 0; i < count; i += 1) {
    const name = `${firstVersion + i}_add_${firstVersion + i}.sql`;
    writeFileSync(
      join(origin, 'supabase/migrations', name),
      `create table if not exists public.t${i} (id int);\n`
    );
  }
  git(origin, 'add', '-A');
  git(origin, 'commit', '-q', '--allow-empty', '-m', `push of ${count}`);
  return git(origin, 'rev-parse', 'HEAD');
}

function run(mode: 'plan' | 'apply', env: Record<string, string> = {}) {
  const checkout = mkdtempSync(join(dir, 'checkout-'));
  git(dir, 'clone', '-q', '--depth=1', `file://${origin}`, checkout);
  const log = join(checkout, 'log');
  const output = join(checkout, 'output');
  const result = spawnSync(
    'bash',
    [join(checkout, 'scripts/e2e-remote/migrate-db.sh'), 'prod', mode],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${join(dir, 'bin')}:${process.env.PATH}`,
        FAKE_LOG: log,
        GITHUB_OUTPUT: output,
        MIGRATE_BACKUP_DIR: join(checkout, 'backups'),
        ...env,
      },
    }
  );
  const read = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : '');
  return {
    status: result.status,
    said: result.stderr,
    applied: read(log).split('\n').filter(Boolean).length,
    outputs: read(output),
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'migrate-limit-'));
  origin = join(dir, 'origin');
  mkdirSync(join(origin, 'scripts/e2e-remote'), { recursive: true });
  mkdirSync(join(origin, 'supabase/migrations'), { recursive: true });
  mkdirSync(join(dir, 'bin'));
  writeFileSync(join(dir, 'bin/docker'), FAKE_DOCKER);
  chmodSync(join(dir, 'bin/docker'), 0o755);
  copyFileSync(SCRIPT, join(origin, 'scripts/e2e-remote/migrate-db.sh'));
  git(origin, 'init', '-q');
  git(origin, 'config', 'uploadpack.allowReachableSHA1InWant', 'true');
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the limit on pending migrations', () => {
  it('lets a release through, however many files it brings', () => {
    const before = pushFiles(0, 21000);
    pushFiles(12, 22000);

    expect(run('plan', { MIGRATE_PUSH_BASE: before })).toMatchObject({
      status: 0,
      outputs: expect.stringContaining('pending=12'),
    });
    expect(run('apply', { MIGRATE_PUSH_BASE: before })).toMatchObject({ status: 0, applied: 12 });
  });

  it('refuses a backlog that no push explains, before anybody is asked to approve it', () => {
    pushFiles(11, 22000);

    const plan = run('plan');
    expect(plan).toMatchObject({ status: 1, outputs: '' });
    expect(plan.said).toContain('11 of them not from this push');
    expect(run('apply')).toMatchObject({ status: 1, applied: 0 });
  });

  it('counts only the files that were waiting before the push', () => {
    pushFiles(10, 21000);
    const before = pushFiles(0, 21500);
    pushFiles(12, 22000);
    expect(run('apply', { MIGRATE_PUSH_BASE: before })).toMatchObject({ status: 0, applied: 22 });

    const later = pushFiles(1, 23000);
    pushFiles(1, 24000);
    expect(run('apply', { MIGRATE_PUSH_BASE: later })).toMatchObject({ status: 1, applied: 0 });
  });

  it.each([
    ['a new branch', '0'.repeat(40)],
    ['a commit the origin does not have', 'a'.repeat(40)],
    ['no commit at all', 'dev'],
  ])('counts every file when the base of the push is %s', (_case, base) => {
    pushFiles(12, 22000);
    expect(run('apply', { MIGRATE_PUSH_BASE: base })).toMatchObject({ status: 1, applied: 0 });
  });

  it('takes the number given by hand', () => {
    pushFiles(12, 22000);
    expect(run('apply', { MIGRATE_MAX_PENDING: '12' })).toMatchObject({ status: 0, applied: 12 });
  });
});
