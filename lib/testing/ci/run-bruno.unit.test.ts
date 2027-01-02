/**
 * @jest-environment node
 *
 * scripts/ci/run-bruno.sh: what it sends, and that production takes reads only.
 * The script runs for real in a copy of the repo's layout where `bru` and `curl`
 * are stand-ins that write down their arguments: nothing is sent anywhere.
 */
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = join(__dirname, '..', '..', '..');
const SIGN_IN = {
  SUPABASE_URL: 'http://auth.invalid',
  SUPABASE_ANON_KEY: 'anon',
  ADMIN_EMAIL: 'admin@example.invalid',
  ADMIN_PASSWORD: randomUUID(), // made up for the run
};

let dir: string;

/** An executable that appends its arguments, one per line, to `<dir>/<name>.calls`. */
function standIn(path: string, name: string, reply = '') {
  const log = join(dir, `${name}.calls`);
  writeFileSync(path, `#!/usr/bin/env bash\nprintf '%s\\n' "$@" >> '${log}'\n${reply}\n`, {
    mode: 0o755,
  });
}

const calls = (name: string) => {
  const log = join(dir, `${name}.calls`);
  return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [];
};

const envFile = (name: string, values: Record<string, string>) =>
  writeFileSync(
    join(dir, name),
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}\n`)
      .join('')
  );

/** Runs the script; only `env` reaches it, never this machine's own variables. */
function run(args: string[], env: Record<string, string> = SIGN_IN) {
  const { status, stderr } = spawnSync('bash', [join(dir, 'scripts/ci/run-bruno.sh'), ...args], {
    encoding: 'utf8',
    env: {
      PATH: `${join(dir, 'bin')}:${process.env.PATH}`,
      ...env,
    } as unknown as NodeJS.ProcessEnv,
  });
  const sent = calls('bru');
  return { status, stderr, sent, files: sent.filter((arg) => arg.endsWith('.bru')) };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'run-bruno-'));
  for (const folder of ['bin', 'scripts/ci', 'node_modules/.bin']) {
    mkdirSync(join(dir, folder), { recursive: true });
  }
  cpSync(join(REPO, 'scripts/ci/run-bruno.sh'), join(dir, 'scripts/ci/run-bruno.sh'));
  cpSync(join(REPO, 'bruno'), join(dir, 'bruno'), { recursive: true });
  standIn(join(dir, 'node_modules/.bin/bru'), 'bru');
  standIn(join(dir, 'bin/curl'), 'curl', `echo '{"access_token":"a-token"}'`);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('run-bruno.sh on production', () => {
  it.each<[string, string[], Record<string, string>]>([
    ['production', ['production'], {}],
    ['production-readonly', ['production-readonly'], {}],
    ['one folder', ['production', 'lessons'], {}],
    [
      'an override to its address',
      ['local'],
      { BRUNO_BASE_URL_OVERRIDE: 'https://strummy.online' },
    ],
    [
      'an override to its other address',
      ['local'],
      { BRUNO_BASE_URL_OVERRIDE: 'https://strummy.vercel.app' },
    ],
    [
      'the name, whatever the address',
      ['production'],
      { BRUNO_BASE_URL_OVERRIDE: 'http://app.invalid' },
    ],
    ...[
      'https://db.strummy.online',
      'https://strummy-db.marszal-arts.online',
      'https://zmlluqqqwrfhygvpfqka.supabase.co',
      'http://192.168.1.75:54321',
      'http://uwh:54321',
      'http://uwo:54321',
      'http://elite:54321',
    ].map((url): [string, string[], Record<string, string>] => [
      `a sign-in at ${url}`,
      ['local'],
      { SUPABASE_URL: url },
    ]),
  ])('refuses a full run, before anything is sent: %s', (_, args, env) => {
    const { status, stderr, sent } = run(args, { ...SIGN_IN, ...env });
    expect(status).toBe(3);
    expect(stderr).toContain('--get-only');
    expect([...sent, ...calls('curl')]).toEqual([]);
  });

  it('refuses a full run when the address comes from .env.bruno.<env>', () => {
    envFile('.env.bruno.local', { BRUNO_BASE_URL_OVERRIDE: 'https://strummy.online' });
    const { status, sent } = run(['local']);
    expect({ status, sent, signIn: calls('curl') }).toEqual({ status: 3, sent: [], signIn: [] });
  });

  it('sends only GET requests with --get-only, and no cron job', () => {
    const { status, sent, files } = run(['production', '--get-only']);
    expect(status).toBe(0);
    expect(sent[sent.indexOf('--env') + 1]).toBe('production');
    expect(files).toContain('./lessons/get-lessons.bru');
    expect(files.filter((file) => !/\/get-[^/]+\.bru$/.test(file))).toEqual([]);
    expect(files.filter((file) => file.includes('cron'))).toEqual([]);
  });

  it.each(['cron', './cron', 'cron/get-cron-daily-report.bru'])(
    'sends nothing when the folder named is %s',
    (folder) => {
      const { status, sent } = run(['production', '--get-only', folder]);
      expect({ status, sent }).toEqual({ status: 2, sent: [] });
    }
  );
});

describe('run-bruno.sh elsewhere', () => {
  it('runs the whole collection, signed in, with the addresses it was given', () => {
    const { status, sent } = run(['local'], {
      ...SIGN_IN,
      BRUNO_BASE_URL_OVERRIDE: 'http://app.invalid',
    });
    expect(status).toBe(0);
    expect(sent.slice(0, 5)).toEqual(['run', '.', '-r', '--env', 'local']);
    expect(sent).toEqual(
      expect.arrayContaining([
        'SUPABASE_URL=http://auth.invalid',
        'baseUrl=http://app.invalid',
        'authToken=a-token',
      ])
    );
    expect(calls('curl')).toContain('http://auth.invalid/auth/v1/token?grant_type=password');
  });

  it("takes the app's own names from .env.local, the local stack before the remote one", () => {
    envFile('.env.local', {
      NEXT_PUBLIC_SUPABASE_LOCAL_URL: 'http://local.invalid',
      NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY: 'local-anon',
      NEXT_PUBLIC_SUPABASE_URL: 'http://remote.invalid',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'remote-anon',
      ADMIN_EMAIL: SIGN_IN.ADMIN_EMAIL,
      ADMIN_PASSWORD: SIGN_IN.ADMIN_PASSWORD,
    });
    const { status, sent } = run(['local'], {});
    expect(status).toBe(0);
    expect(sent).toEqual(
      expect.arrayContaining(['SUPABASE_URL=http://local.invalid', 'SUPABASE_ANON_KEY=local-anon'])
    );
    expect(calls('curl')).toEqual(
      expect.arrayContaining([
        'http://local.invalid/auth/v1/token?grant_type=password',
        'apikey: local-anon',
      ])
    );
  });

  it('runs in full against a stack on this machine', () => {
    const { status } = run(['local'], { ...SIGN_IN, SUPABASE_URL: 'http://localhost:54321' });
    expect(status).toBe(0);
  });

  it.each([
    ['an environment without a file', ['staging']],
    ['a misspelt option', ['local', '--getonly']],
  ])('refuses %s', (_, args) => {
    const { status, sent } = run(args);
    expect({ status, sent }).toEqual({ status: 2, sent: [] });
  });
});
