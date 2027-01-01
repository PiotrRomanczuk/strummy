/**
 * @jest-environment node
 */
import { POST } from './route';
import { createClient } from '@/lib/supabase/server';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';
import { fakeSupabase } from '@/lib/testing/query-chain-mock';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/supabase/server', () => ({ createClient: jest.fn() }));

const post = (body: BodyInit | object = { matchId: '11111111-1111-4111-8111-111111111111' }) =>
  POST(
    new Request('http://localhost/api/spotify/matches/reject', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );

function useDatabase(script: Parameters<typeof fakeSupabase>[0]) {
  const fake = fakeSupabase(script);
  jest.mocked(createClient).mockResolvedValue(fake.client as never);
  return fake;
}

describe('POST /api/spotify/matches/reject', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('role table: admin only', () => {
    expectRoleTable(() => post(), { allowed: ['admin'], mutating: true });
  });

  it('answers 400 when matchId is missing', async () => {
    useDatabase({});
    expect((await post({})).status).toBe(400);
  });

  it('rejects the match and records the reviewer profile id', async () => {
    const { calls } = useDatabase({ spotify_matches: [{ data: null }] });

    const response = await post();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, message: 'Match rejected' });
    expect(calls('spotify_matches', 'update')[0][0]).toMatchObject({
      status: 'rejected',
      reviewed_by: 'profile-1',
    });
  });

  it('answers a database failure with fixed text, not the driver message', async () => {
    useDatabase({ spotify_matches: [{ error: { message: 'violates foreign key "secret"' } }] });

    const response = await post();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Failed to reject match' });
  });

  it.each([
    ['malformed JSON', '{not json'],
    ['an id that is not a uuid', { matchId: 'match-1' }],
  ])('answers 400 for %s', async (_case, body) => {
    useDatabase({});
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'matchId is required' });
  });
});
