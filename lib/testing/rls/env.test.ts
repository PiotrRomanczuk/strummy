import { assertNotProductionUrl, describeIfRls, isRlsTestEnvAvailable, readRlsEnv } from './env';

/**
 * The RLS suites seed and delete auth users. readRlsEnv() is the only thing
 * between them and production: it must refuse every production address and
 * must never pick one by default (on uwh, where the CI runner lives,
 * 127.0.0.1:54321 is StudentProduction). OpenProject #2906.
 */
const URL_KEYS = [
  'RLS_TEST_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_LOCAL_URL',
  'NEXT_PUBLIC_SUPABASE_URL',
] as const;
const KEY_KEYS = [
  'RLS_TEST_SERVICE_ROLE_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_LOCAL_SERVICE_ROLE_KEY',
  'RLS_TEST_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'SUPABASE_ANON_KEY',
] as const;
const ALL_KEYS = [...URL_KEYS, ...KEY_KEYS];

const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  ALL_KEYS.forEach((key) => {
    saved[key] = process.env[key];
    delete process.env[key];
  });
  process.env.RLS_TEST_SERVICE_ROLE_KEY = 'service-role-key';
  process.env.RLS_TEST_ANON_KEY = 'anon-key';
});

afterEach(() => {
  ALL_KEYS.forEach((key) => {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  });
});

describe('readRlsEnv', () => {
  it('returns null when no database address is set, instead of a default', () => {
    expect(readRlsEnv()).toBeNull();
    expect(isRlsTestEnvAvailable()).toBe(false);
  });

  it.each(['RLS_TEST_SERVICE_ROLE_KEY', 'RLS_TEST_ANON_KEY'])('returns null without %s', (key) => {
    process.env.RLS_TEST_SUPABASE_URL = 'http://192.168.1.75:55321';
    delete process.env[key];
    expect(readRlsEnv()).toBeNull();
  });

  it.each([
    ['prod Kong on the LAN', 'http://192.168.1.75:54321'],
    ['prod Kong from uwh (IPv4 loopback)', 'http://127.0.0.1:54321'],
    ['prod Kong from uwh (localhost)', 'http://localhost:54321'],
    ['prod Kong from uwh (IPv6 loopback)', 'http://[::1]:54321'],
    ['localhost in capitals', 'http://LOCALHOST:54321/'],
    ['the cloud project', 'https://zmlluqqqwrfhygvpfqka.supabase.co'],
    ['the prod tunnel', 'https://strummy-db.marszal-arts.online'],
    ['the prod database host', 'https://db.strummy.online'],
    ['the prod stack name', 'http://supabase_kong_StudentProduction:8000'],
    ['the app domain', 'https://strummy.vercel.app'],
  ])('throws for %s', (_label, url) => {
    process.env.RLS_TEST_SUPABASE_URL = url;
    expect(() => readRlsEnv()).toThrow(/refuses to run against production-shaped URL/);
  });

  it('throws when a production address is inherited from NEXT_PUBLIC_SUPABASE_URL', () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54321';
    expect(() => readRlsEnv()).toThrow(/127\.0\.0\.1:54321/);
  });

  it.each([
    ['dev Kong on the LAN', 'http://192.168.1.75:55321'],
    ['dev Kong from uwh (IPv4 loopback)', 'http://127.0.0.1:55321'],
    ['dev Kong from uwh (localhost)', 'http://localhost:55321'],
    ['dev Kong from uwh (IPv6 loopback)', 'http://[::1]:55321'],
  ])('lets %s through', (_label, url) => {
    process.env.RLS_TEST_SUPABASE_URL = url;
    expect(readRlsEnv()).toEqual({
      supabaseUrl: url,
      serviceRoleKey: 'service-role-key',
      anonKey: 'anon-key',
    });
  });

  it('prefers RLS_TEST_SUPABASE_URL over the generic variables', () => {
    process.env.RLS_TEST_SUPABASE_URL = 'http://192.168.1.75:55321';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://db.strummy.online';
    expect(readRlsEnv()?.supabaseUrl).toBe('http://192.168.1.75:55321');
  });

  it('falls back to NEXT_PUBLIC_SUPABASE_LOCAL_URL and the .env.local keys', () => {
    delete process.env.RLS_TEST_SERVICE_ROLE_KEY;
    delete process.env.RLS_TEST_ANON_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL = 'http://192.168.1.75:55321';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'local-service';
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY = 'local-anon';
    expect(readRlsEnv()).toEqual({
      supabaseUrl: 'http://192.168.1.75:55321',
      serviceRoleKey: 'local-service',
      anonKey: 'local-anon',
    });
  });
});

describe('assertNotProductionUrl', () => {
  it.each([
    'http://0.0.0.0:54321',
    'http://127.0.1.1:54321',
    'postgresql://u:p@127.0.0.1:54322/postgres',
    'http://uwh:54321',
    'postgresql://u:p@elite:54322/postgres',
  ])('refuses %s', (url) => {
    expect(() => assertNotProductionUrl(url)).toThrow(/refuses to run/);
  });

  it.each(['http://127.0.0.1:55321', 'http://0.0.0.0:55322', 'http://uwh:55321'])(
    'allows the dev ports at %s',
    (url) => {
      expect(() => assertNotProductionUrl(url)).not.toThrow();
    }
  );

  it('names the caller in the refusal', () => {
    expect(() => assertNotProductionUrl('http://localhost:54321', 'The verify CLI')).toThrow(
      /^The verify CLI refuses/
    );
  });
});

describe('describeIfRls', () => {
  const realDescribe = globalThis.describe;

  afterEach(() => {
    globalThis.describe = realDescribe;
  });

  function fakeDescribe() {
    const fake = Object.assign(jest.fn(), { skip: jest.fn() });
    globalThis.describe = fake as unknown as jest.Describe;
    return fake;
  }

  it('skips the suite when no database address is set', () => {
    const body = () => undefined;
    const fake = fakeDescribe();
    describeIfRls('suite', body);
    expect(fake.skip).toHaveBeenCalledWith('suite', body);
    expect(fake).not.toHaveBeenCalled();
  });

  it('runs the suite against an allowed address', () => {
    process.env.RLS_TEST_SUPABASE_URL = 'http://192.168.1.75:55321';
    const body = () => undefined;
    const fake = fakeDescribe();
    describeIfRls('suite', body);
    expect(fake).toHaveBeenCalledWith('suite', body);
    expect(fake.skip).not.toHaveBeenCalled();
  });
});
