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
jest.mock('@/lib/spotify', () => ({ getTrack: jest.fn() }));

const MATCH_ID = '123e4567-e89b-12d3-a456-426614174000';
const MATCH = {
  id: MATCH_ID,
  song_id: 'song-1',
  url: 'https://open.spotify.com/track/abc123',
  duration_ms: 180000,
  release_date: '1975-11-21',
  songs: { id: 'song-1', title: 'Bohemian Rhapsody', author: 'Queen' },
};

const post = (body: unknown = { matchId: MATCH_ID, action: 'approve' }) =>
  POST(
    new Request('http://localhost/api/spotify/matches/action', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

function useDatabase(script: Parameters<typeof fakeSupabase>[0]) {
  const fake = fakeSupabase(script);
  jest.mocked(createTypedClient).mockResolvedValue(fake.client as never);
  return fake;
}

describe('POST /api/spotify/matches/action', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('role table: admin only', () => {
    expectRoleTable(() => post(), { allowed: ['admin'], mutating: true });
  });

  it('answers 400 for an invalid body', async () => {
    useDatabase({});
    expect((await post({ matchId: 'not-a-uuid', action: 'approve' })).status).toBe(400);
  });

  it('answers 404 when the match is not pending', async () => {
    useDatabase({ spotify_matches: [{ data: null, error: { message: 'no rows' } }] });
    expect((await post()).status).toBe(404);
  });

  it('approves: updates the song and records the reviewer profile id', async () => {
    const { calls } = useDatabase({
      spotify_matches: [{ data: MATCH }, { data: null }, { data: null }],
      songs: [{ data: null }],
    });

    const response = await post();

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, action: 'approved' });
    expect(calls('songs', 'update')[0][0]).toMatchObject({ spotify_link_url: MATCH.url });
    const matchUpdates = calls('spotify_matches', 'update');
    expect(matchUpdates[matchUpdates.length - 1][0]).toMatchObject({
      status: 'approved',
      reviewed_by: 'profile-1',
    });
  });

  it('rejects: marks the match rejected by the caller profile', async () => {
    const { calls } = useDatabase({ spotify_matches: [{ data: MATCH }, { data: null }] });

    const response = await post({ matchId: MATCH_ID, action: 'reject' });

    expect(await response.json()).toMatchObject({ success: true, action: 'rejected' });
    expect(calls('spotify_matches', 'update')[0][0]).toMatchObject({
      status: 'rejected',
      reviewed_by: 'profile-1',
    });
  });

  it('answers a song update failure with fixed text, not the driver message', async () => {
    useDatabase({
      spotify_matches: [{ data: MATCH }],
      songs: [{ error: { message: 'permission denied for table songs' } }],
    });

    const response = await post();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Failed to update song' });
  });
});
