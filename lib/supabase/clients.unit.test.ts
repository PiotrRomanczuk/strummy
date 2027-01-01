/**
 * @jest-environment node
 *
 * Every way the app gets a Supabase client, checked by the request it sends:
 * the client library runs for real, only `fetch` is recorded. Which group of
 * variables wins is pinned in config.unit.test.ts; here it is that each client
 * uses the group it was given, with the key it is meant to have.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

jest.mock('@supabase/supabase-js', () =>
  jest.requireActual('@supabase/supabase-js/dist/index.cjs')
);
jest.mock('@/lib/logger', () => ({ logger: { error: jest.fn() } }));
jest.mock('next/headers', () => ({ cookies: () => mockCookieStore() }));
jest.unmock('./client'); // jest.setup.js fakes it for every other suite

const LOCAL = {
  NEXT_PUBLIC_SUPABASE_LOCAL_URL: 'http://local.test',
  NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY: 'local-anon',
  SUPABASE_LOCAL_SERVICE_ROLE_KEY: 'local-service',
};
const REMOTE = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://remote.test',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'remote-anon',
  SUPABASE_SERVICE_ROLE_KEY: 'remote-service',
};
const BOTH = { ...LOCAL, ...REMOTE };

let cookie = '';
/** `cookies()` of a request, reading the same string the browser holds. */
async function mockCookieStore() {
  const all = cookie
    .split('; ')
    .filter(Boolean)
    .map((pair) => ({ name: pair.split('=')[0], value: pair.split('=')[1] }));
  return {
    get: (name: string) => all.find((entry) => entry.name === name),
    getAll: () => all,
    set: () => undefined,
  };
}

function setEnv(vars: Record<string, string>) {
  const env: Record<string, string | undefined> = { ...process.env };
  for (const name of Object.keys(env)) if (name.includes('SUPABASE')) delete env[name];
  jest.replaceProperty(process, 'env', { ...env, ...vars } as NodeJS.ProcessEnv);
}

type Client = Pick<SupabaseClient, 'from'>;
type Open = (options?: { forceRemote?: boolean }) => Promise<Client>;

const adminClient: Open = async (options) => (await import('./admin')).createAdminClient(options);
/** The clients that act as the signed-in user: they read the choice from the cookie. */
const SESSION_CLIENTS: [name: string, open: Open][] = [
  ['server', async () => (await import('./server')).createClient()],
  ['typed server', async () => (await import('./typed-server')).createTypedClient()],
  ['browser', async () => (await import('./client')).createClient()],
  ['typed browser', async () => (await import('./typed-browser')).createTypedBrowserClient()],
  ['shared browser', async () => (await import('./index')).supabase],
];

/** Address and keys of the one request a query through `client` makes. */
async function requestOf(client: Client) {
  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async () => Response.json([]));
  await client.from('songs').select('id');
  const [[input, init]] = fetchSpy.mock.calls;
  const headers = new Headers(init?.headers);
  return {
    origin: new URL(String(input)).origin,
    apikey: headers.get('apikey'),
    authorization: headers.get('authorization'),
  };
}
type Side = 'local' | 'remote';
const ORIGIN = { local: 'http://local.test', remote: 'https://remote.test' };
const requestWith = (side: Side, role: 'anon' | 'service') => ({
  origin: ORIGIN[side],
  apikey: `${side}-${role}`,
  authorization: `Bearer ${side}-${role}`,
});

beforeEach(() => {
  jest.resetModules();
  cookie = '';
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: Object.defineProperty({}, 'cookie', { get: () => cookie }),
  });
});
afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
  jest.restoreAllMocks();
});

describe('the admin client', () => {
  it.each<[string, Record<string, string>, { forceRemote?: boolean }, Side]>([
    ['local, when both groups are set', BOTH, {}, 'local'],
    ['remote, when only it is set', REMOTE, {}, 'remote'],
    ['remote on request', BOTH, { forceRemote: true }, 'remote'],
  ])('sends the service-role key: %s', async (_why, env, options, side) => {
    setEnv(env);
    expect(await requestOf(await adminClient(options))).toEqual(requestWith(side, 'service'));
  });

  it('names the person it works for, and nobody when there is none', async () => {
    setEnv(LOCAL);
    const { createAdminClient, AUDIT_ACTOR_HEADER } = await import('./admin');
    const { runWithRequestContext } = await import('@/lib/logger/request-context');
    const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async () => Response.json([]));
    const actorOf = async (client: Client) => {
      await client.from('songs').select('id');
      return new Headers(fetchSpy.mock.lastCall?.[1]?.headers).get(AUDIT_ACTOR_HEADER);
    };
    const inRequest = (actorProfileId?: string) =>
      runWithRequestContext({ profileId: 'p-1' }, () => createAdminClient({ actorProfileId }));

    expect(await actorOf(createAdminClient())).toBeNull();
    expect(await actorOf(inRequest())).toBe('p-1');
    expect(await actorOf(inRequest('p-2'))).toBe('p-2');
  });

  it('keeps no session and refreshes no token', async () => {
    setEnv(LOCAL);
    const { auth } = (await import('./admin')).createAdminClient();
    expect(auth).toMatchObject({ persistSession: false, autoRefreshToken: false });
  });

  it.each([
    ['nothing is set', {}],
    ['only the public keys are set', { ...REMOTE, SUPABASE_SERVICE_ROLE_KEY: '' }],
  ])('is not created when %s', async (_why, env) => {
    setEnv(env);
    await expect(adminClient()).rejects.toThrow('configuration missing');
  });
});

describe.each(SESSION_CLIENTS)('the %s client', (_name, open) => {
  it.each<[string, string, Side]>([
    ['no cookie', '', 'local'],
    ['the cookie says local', 'sb-provider-preference=local', 'local'],
    ['the cookie says remote', 'sb-provider-preference=remote', 'remote'],
    ['it says so among others', 'a=1; sb-provider-preference=remote; b=2', 'remote'],
    ['only a similar cookie says so', 'x-sb-provider-preference=remote', 'local'],
    ['it says something else', 'sb-provider-preference=remotely', 'local'],
  ])('sends the anon key of the chosen group: %s', async (_why, sent, side) => {
    setEnv(BOTH);
    cookie = sent;
    expect(await requestOf(await open())).toEqual(requestWith(side, 'anon'));
  });

  it.each(['', 'sb-provider-preference=local', 'sb-provider-preference=remote'])(
    'uses the remote group when it is the only one, whatever the cookie says (%p)',
    async (sent) => {
      setEnv(REMOTE);
      cookie = sent;
      expect(await requestOf(await open())).toEqual(requestWith('remote', 'anon'));
    }
  );

  it('refuses the remote choice when only the local group is set', async () => {
    setEnv(LOCAL);
    cookie = 'sb-provider-preference=remote';
    await expect(open().then(requestOf)).rejects.toThrow('Supabase configuration missing');
  });

  it.each(['  ', 'local.test:55321', 'localhost:55321'])(
    'refuses the local address %p instead of opening the remote database',
    async (url) => {
      setEnv({ ...BOTH, NEXT_PUBLIC_SUPABASE_LOCAL_URL: url });
      await expect(open().then(requestOf)).rejects.toThrow(/supabaseUrl/);
    }
  );
});

it('loading the shared browser client needs no configuration; its first use does', async () => {
  setEnv({});
  const { supabase } = await import('./index');
  expect(() => supabase.from('songs')).toThrow('Supabase configuration missing');
});
