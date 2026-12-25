/**
 * @jest-environment node
 */
import { POST } from './route';
import { createTypedClient } from '@/lib/supabase/typed-server';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';
import { fakeSupabase } from '@/lib/testing/query-chain-mock';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/supabase/typed-server', () => ({ createTypedClient: jest.fn() }));

const MATCH = {
  id: '11111111-1111-4111-8111-111111111111',
  song_id: '22222222-2222-4222-8222-222222222222',
  track_id: 'track-1',
  url: 'https://open.spotify.com/track/abc123',
  duration_ms: 240000,
  release_date: '1980-05-15',
  artist_name: 'Test Artist',
  cover_image_url: 'https://i.scdn.co/image/test.jpg',
};

const post = (
  body: unknown = {
    matchId: '11111111-1111-4111-8111-111111111111',
    songId: '22222222-2222-4222-8222-222222222222',
  }
) =>
  POST(
    new Request('http://localhost/api/spotify/matches/approve', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

function useDatabase(script: Parameters<typeof fakeSupabase>[0]) {
  const fake = fakeSupabase(script);
  jest.mocked(createTypedClient).mockResolvedValue(fake.client as never);
  return fake;
}

describe('POST /api/spotify/matches/approve', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('role table: admin only', () => {
    expectRoleTable(() => post(), { allowed: ['admin'], mutating: true });
  });

  it('answers 400 when matchId or songId is missing', async () => {
    useDatabase({});
    expect((await post({ songId: '22222222-2222-4222-8222-222222222222' })).status).toBe(400);
    expect((await post({ matchId: '11111111-1111-4111-8111-111111111111' })).status).toBe(400);
    expect((await post({ matchId: 'match-1', songId: 'song-1' })).status).toBe(400);
  });

  it('answers 404 when the match does not exist', async () => {
    useDatabase({ spotify_matches: [{ data: null, error: { message: 'Not found' } }] });
    expect((await post()).status).toBe(404);
  });

  it('copies the match to the song and records the reviewer profile id', async () => {
    const { calls } = useDatabase({
      spotify_matches: [{ data: MATCH }, { data: null }, { data: null }],
      songs: [{ data: null }],
    });

    const response = await post();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
      message: 'Match approved and song updated',
    });
    expect(calls('songs', 'update')[0][0]).toMatchObject({
      spotify_link_url: MATCH.url,
      duration_ms: 240000,
      release_year: 1980,
      author: 'Test Artist',
      cover_image_url: MATCH.cover_image_url,
    });
    const matchUpdates = calls('spotify_matches', 'update');
    // profile id of the caller, not the auth id (#1079)
    expect(matchUpdates[matchUpdates.length - 1][0]).toMatchObject({
      status: 'approved',
      reviewed_by: 'profile-1',
    });
  });

  it('answers a database failure with fixed text, not the driver message', async () => {
    useDatabase({
      spotify_matches: [{ data: MATCH }],
      songs: [{ error: { message: 'relation "secret_table" violates constraint' } }],
    });

    const response = await post();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Failed to approve match' });
  });
});
