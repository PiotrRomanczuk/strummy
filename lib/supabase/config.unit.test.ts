/**
 * @jest-environment node
 *
 * Which Supabase the app connects to: the local group of variables (LOCAL_*)
 * or the remote one (REMOTE_*, else the plain names). Real `config.ts`, loaded
 * fresh for every environment; the values are labels that name their variable,
 * so a row reads "with these set, these are used".
 */
import type * as ConfigModule from './config';

const mockLogError = jest.fn();
jest.mock('@/lib/logger', () => ({ logger: { error: mockLogError } }));

const VARIABLES = {
  'local.url': ['NEXT_PUBLIC_SUPABASE_LOCAL_URL', 'http://local.test'],
  'local.anon': ['NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY', 'local-anon'],
  'local.service': ['SUPABASE_LOCAL_SERVICE_ROLE_KEY', 'local-service'],
  'remote.url': ['NEXT_PUBLIC_SUPABASE_REMOTE_URL', 'https://remote.test'],
  'remote.anon': ['NEXT_PUBLIC_SUPABASE_REMOTE_ANON_KEY', 'remote-anon'],
  'remote.service': ['SUPABASE_REMOTE_SERVICE_ROLE_KEY', 'remote-service'],
  'plain.url': ['NEXT_PUBLIC_SUPABASE_URL', 'https://plain.test'],
  'plain.anon': ['NEXT_PUBLIC_SUPABASE_ANON_KEY', 'plain-anon'],
  'plain.service': ['SUPABASE_SERVICE_ROLE_KEY', 'plain-service'],
} as const;
type Name = keyof typeof VARIABLES;
const NAMES = Object.keys(VARIABLES) as Name[];
const value = (name: Name) => VARIABLES[name][1];

const LOCAL: Name[] = ['local.url', 'local.anon', 'local.service'];
const REMOTE: Name[] = ['remote.url', 'remote.anon', 'remote.service'];
const PLAIN: Name[] = ['plain.url', 'plain.anon', 'plain.service'];
const NODE_ENVS = ['development', 'test', 'production'];
const FORCE_REMOTE = [false, true];

/** The named variables (labels, or the given raw values), and no other Supabase one. */
function setEnv(set: readonly Name[], nodeEnv = 'test', raw: Partial<Record<Name, string>> = {}) {
  const env: Record<string, string | undefined> = { ...process.env, NODE_ENV: nodeEnv };
  for (const name of NAMES) delete env[VARIABLES[name][0]];
  for (const name of set) env[VARIABLES[name][0]] = raw[name] ?? value(name);
  jest.replaceProperty(process, 'env', env as NodeJS.ProcessEnv);
}

function loadConfig(): Promise<typeof ConfigModule> {
  jest.resetModules();
  return import('./config');
}

/** What the function returns, or the message it refuses with. */
function outcome<T>(read: () => T): T | string {
  try {
    return read();
  } catch (error) {
    return (error as Error).message;
  }
}

afterEach(() => jest.restoreAllMocks());

type Row = [why: string, set: Name[], forceRemote: boolean, used: Name[] | 'refused'];

const SESSION: Row[] = [
  ['the local pair alone', LOCAL, false, ['local.url', 'local.anon']],
  ['the plain names alone', PLAIN, false, ['plain.url', 'plain.anon']],
  ['the REMOTE_* names alone', REMOTE, false, ['remote.url', 'remote.anon']],
  ['local before remote', NAMES, false, ['local.url', 'local.anon']],
  ['REMOTE_* before plain', [...REMOTE, ...PLAIN], false, ['remote.url', 'remote.anon']],
  // REMOTE_* are documented as alternative names, so each one is looked up on its own.
  ['a REMOTE_* url, plain key', ['remote.url', 'plain.anon'], false, ['remote.url', 'plain.anon']],
  ['a plain url, REMOTE_* key', ['plain.url', 'remote.anon'], false, ['plain.url', 'remote.anon']],
  ['remote on request', NAMES, true, ['remote.url', 'remote.anon']],
  ['plain on request', [...LOCAL, ...PLAIN], true, ['plain.url', 'plain.anon']],
  ['remote on request, only local set', LOCAL, true, 'refused'],
  ['a local url without its key', ['local.url', ...PLAIN], false, ['plain.url', 'plain.anon']],
  ['a local key without its url', ['local.anon', ...PLAIN], false, ['plain.url', 'plain.anon']],
  ['a local url with a remote key', ['local.url', 'plain.anon'], false, 'refused'],
  ['a remote url with a local key', ['plain.url', 'local.anon'], false, 'refused'],
  ['only a local url', ['local.url'], false, 'refused'],
  ['only a remote url', ['plain.url'], false, 'refused'],
  ['only a remote key', ['plain.anon'], false, 'refused'],
  ['only the service keys', ['local.service', 'plain.service'], false, 'refused'],
  ['nothing', [], false, 'refused'],
  ['nothing, remote on request', [], true, 'refused'],
];

const ADMIN: Row[] = [
  ['the local group alone', LOCAL, false, LOCAL],
  ['the plain names alone', PLAIN, false, PLAIN],
  ['the REMOTE_* names alone', REMOTE, false, REMOTE],
  ['local before remote', NAMES, false, LOCAL],
  ['a REMOTE_* service key before the plain one', [...REMOTE, 'plain.service'], false, REMOTE],
  [
    'a plain service key for a REMOTE_* url',
    ['remote.url', 'remote.anon', 'plain.service'],
    false,
    ['remote.url', 'remote.anon', 'plain.service'],
  ],
  ['remote on request', NAMES, true, REMOTE],
  ['plain on request', [...LOCAL, ...PLAIN], true, PLAIN],
  ['a remote pair without a service key', ['plain.url', 'plain.anon'], false, 'refused'],
  ['a local pair without any service key', ['local.url', 'local.anon'], false, 'refused'],
  [
    'a remote pair with a local service key',
    ['plain.url', 'plain.anon', 'local.service'],
    false,
    'refused',
  ],
  [
    'remote on request without its service key',
    [...LOCAL, 'plain.url', 'plain.anon'],
    true,
    'refused',
  ],
];

describe.each(NODE_ENVS)('with NODE_ENV=%s', (nodeEnv) => {
  it.each(SESSION)('address and anon key: %s', async (_why, set, forceRemote, used) => {
    setEnv(set, nodeEnv);
    const { getSupabaseConfig } = await loadConfig();
    if (used === 'refused') {
      expect(() => getSupabaseConfig({ forceRemote })).toThrow('Supabase configuration missing');
      expect(mockLogError).toHaveBeenCalledTimes(1);
      return;
    }
    expect(getSupabaseConfig({ forceRemote })).toEqual({
      url: value(used[0]),
      anonKey: value(used[1]),
      isLocal: used[0] === 'local.url',
    });
    expect(mockLogError).not.toHaveBeenCalled();
  });

  it.each(ADMIN)('service-role key: %s', async (_why, set, forceRemote, used) => {
    setEnv(set, nodeEnv);
    const { getSupabaseAdminConfig } = await loadConfig();
    if (used === 'refused') {
      expect(() => getSupabaseAdminConfig({ forceRemote })).toThrow(
        'Supabase Admin configuration missing'
      );
      return;
    }
    expect(getSupabaseAdminConfig({ forceRemote })).toEqual({
      url: value(used[0]),
      anonKey: value(used[1]),
      serviceRoleKey: value(used[2]),
      isLocal: used[0] === 'local.url',
    });
  });
});

it('refuses an admin config without any address before looking at the service key', async () => {
  setEnv(['plain.service', 'local.service']);
  const { getSupabaseAdminConfig } = await loadConfig();
  expect(() => getSupabaseAdminConfig()).toThrow('Supabase configuration missing');
});

/** Calls `check` for all 512 sets of variables, with and without the remote request. */
function forEveryEnvironment(check: (set: Name[], forceRemote: boolean) => void) {
  for (let bits = 0; bits < 2 ** NAMES.length; bits++) {
    const set = NAMES.filter((_name, i) => bits & (1 << i));
    setEnv(set);
    for (const forceRemote of FORCE_REMOTE) check(set, forceRemote);
  }
}

describe('in every combination of the nine variables', () => {
  it('takes the address and the anon key from one side, and the local side only when its pair is complete', async () => {
    const { getSupabaseConfig } = await loadConfig();
    const localUsed: boolean[] = [];
    forEveryEnvironment((set, forceRemote) => {
      const isLocalExpected =
        !forceRemote && set.includes('local.url') && set.includes('local.anon');
      const config = outcome(() => getSupabaseConfig({ forceRemote }));
      if (typeof config === 'string') {
        expect(isLocalExpected).toBe(false);
        return;
      }
      localUsed.push(config.isLocal);
      expect({ set, forceRemote, isLocal: config.isLocal }).toEqual({
        set,
        forceRemote,
        isLocal: isLocalExpected,
      });
      expect(config.url === value('local.url')).toBe(isLocalExpected);
      expect(config.anonKey === value('local.anon')).toBe(isLocalExpected);
    });
    expect([localUsed.includes(true), localUsed.includes(false)]).toEqual([true, true]);
  });

  it('gives the admin config the same address as the session config', async () => {
    const { getSupabaseConfig, getSupabaseAdminConfig } = await loadConfig();
    let compared = 0;
    forEveryEnvironment((_set, forceRemote) => {
      const admin = outcome(() => getSupabaseAdminConfig({ forceRemote }));
      if (typeof admin === 'string') return;
      const { serviceRoleKey, ...rest } = admin;
      expect(serviceRoleKey).toMatch(/service$/);
      expect(rest).toEqual(getSupabaseConfig({ forceRemote }));
      compared++;
    });
    expect(compared).toBeGreaterThan(0);
  });

  it('never puts a key into the error it throws or the line it logs', async () => {
    const { getSupabaseConfig, getSupabaseAdminConfig } = await loadConfig();
    const thrown: string[] = [];
    forEveryEnvironment((_set, forceRemote) => {
      for (const read of [getSupabaseConfig, getSupabaseAdminConfig]) {
        const result = outcome(() => read({ forceRemote }));
        if (typeof result === 'string') thrown.push(result);
      }
    });
    const logged = mockLogError.mock.calls;
    expect(thrown.length).toBeGreaterThan(0);
    expect(logged.length).toBeGreaterThan(0);
    expect(JSON.stringify([thrown, logged])).not.toMatch(/-(anon|service)\b/);
  });
});

describe('values that are set but unusable', () => {
  it.each(NAMES.flatMap((name) => FORCE_REMOTE.map((force) => [name, force] as const)))(
    'an empty %s counts as not set (remote on request: %s)',
    async (name, forceRemote) => {
      const { getSupabaseAdminConfig } = await loadConfig();
      setEnv(NAMES.filter((other) => other !== name));
      const withoutIt = outcome(() => getSupabaseAdminConfig({ forceRemote }));
      setEnv(NAMES, 'test', { [name]: '' });
      expect(outcome(() => getSupabaseAdminConfig({ forceRemote }))).toEqual(withoutIt);
    }
  );

  it.each([
    ['whitespace', '  '],
    ['an address without a scheme', 'local.test:55321'],
  ])('%s in the local url is handed on, not replaced by the remote address', async (_what, url) => {
    setEnv(NAMES, 'development', { 'local.url': url });
    const { getSupabaseConfig } = await loadConfig();
    // The client refuses it (clients.unit.test.ts): the mistake shows, no other database opens.
    expect(getSupabaseConfig()).toEqual({ url, anonKey: value('local.anon'), isLocal: true });
  });
});
