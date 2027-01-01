/**
 * @jest-environment node
 *
 * Whom the database sees behind the server client: nobody, the session in the
 * cookies, or the token a request came with. The client library runs for real,
 * only `fetch` is recorded (as in clients.unit.test.ts).
 */
import { createClient } from './server';

jest.mock('@supabase/supabase-js', () =>
  jest.requireActual('@supabase/supabase-js/dist/index.cjs')
);
jest.mock('next/headers', () => ({ cookies: async () => mockStore }));

const jar = new Map<string, string>();
let isReadOnly = false;
const mockStore = {
  get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
  getAll: () => [...jar].map(([name, value]) => ({ name, value })),
  set: (name: string, value: string) => {
    if (isReadOnly) throw new Error('Cookies can only be modified in a Server Action');
    jar.set(name, value);
  },
};

/** An unsigned session token: nothing here verifies it. */
const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const session = () => ({
  access_token: `${part({ alg: 'HS256' })}.${part({ sub: 'u1', exp: 4_102_444_800 })}.c2ln`,
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: 3600,
  user: { id: 'u1', email: 'u1@example.com' },
});

describe('createClient (server)', () => {
  const realFetch = global.fetch;
  let sent: Request[];

  beforeEach(() => {
    jar.clear();
    isReadOnly = false;
    sent = [];
    jest.replaceProperty(process, 'env', {
      ...process.env,
      NEXT_PUBLIC_SUPABASE_LOCAL_URL: 'http://db.test',
      NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY: 'anon-key',
    });
    global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      sent.push(request);
      const body = request.url.includes('/auth/v1/token') ? session() : [];
      return new Response(JSON.stringify(body), {
        headers: { 'content-type': 'application/json' },
      });
    };
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  const signIn = async () => {
    const client = await createClient();
    return client.auth.signInWithPassword({ email: 'u1@example.com', password: 'x' });
  };

  it('asks the database as anonymous when there is no session', async () => {
    await (await createClient()).from('lessons').select('id');
    expect(sent[0].headers.get('Authorization')).toBe('Bearer anon-key');
  });

  it('asks the database with the token the request came with, also next to a cookie', async () => {
    await signIn();
    const client = await createClient({ authorization: 'Bearer token-of-the-request' });
    await client.from('lessons').select('id');
    expect(sent.at(-1)?.headers.get('Authorization')).toBe('Bearer token-of-the-request');
  });

  it('keeps a new session in the cookies and uses it for the next client', async () => {
    const { data } = await signIn();
    expect(jar.size).toBeGreaterThan(0);

    await (await createClient()).from('lessons').select('id');
    expect(sent.at(-1)?.headers.get('Authorization')).toBe(`Bearer ${data.session?.access_token}`);
  });

  it('works where cookies are read-only (a Server Component)', async () => {
    isReadOnly = true;
    expect((await signIn()).error).toBeNull();
    expect(jar.size).toBe(0);
  });
});
