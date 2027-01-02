/**
 * @jest-environment node
 */
import { POST } from './route';
import { createTypedClient } from '@/lib/supabase/typed-server';
import { searchSongsWithAI } from '@/lib/services/enhanced-spotify-search';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';
import { fakeSupabase } from '@/lib/testing/query-chain-mock';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/supabase/typed-server', () => ({ createTypedClient: jest.fn() }));

// Route delegates matching to the AI-enhanced search service
// (see enhanced-spotify-search.ts).
jest.mock('@/lib/services/enhanced-spotify-search', () => ({
  searchSongsWithAI: jest.fn(),
}));

const sync = () => POST(new Request('http://localhost/api/spotify/sync', { method: 'POST' }));

function useDatabase(script: Parameters<typeof fakeSupabase>[0]) {
  const fake = fakeSupabase(script);
  jest.mocked(createTypedClient).mockResolvedValue(fake.client as never);
  return fake;
}

describe('Spotify Sync API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('role table: admin only', () => {
    expectRoleTable(sync, { allowed: ['admin'], mutating: true });
  });

  it('answers a song query failure with fixed text, not the driver message', async () => {
    useDatabase({ songs: [{ error: { message: 'column "secret" does not exist' } }] });

    const res = await sync();

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Failed to load songs' });
  });

  describe.each(['false', 'true'])('a demo account, DEMO_WRITES_ENABLED=%s', (writes) => {
    const original = process.env.DEMO_WRITES_ENABLED;
    beforeEach(() => {
      process.env.DEMO_WRITES_ENABLED = writes;
    });
    afterEach(() => {
      if (original === undefined) delete process.env.DEMO_WRITES_ENABLED;
      else process.env.DEMO_WRITES_ENABLED = original;
    });

    // The route is the admin's: a demo teacher is refused by the role, a demo admin as a demo account.
    it.each([
      ['demo-teacher', 'Forbidden'],
      ['demo-admin', 'AI features are not available on demo accounts'],
    ] as const)('refuses a %s without matching anything', async (caller, error) => {
      callAs(caller);
      useDatabase({ songs: [{ data: [{ id: '1', title: 'Song 1', author: 'Artist 1' }] }] });

      const res = await sync();

      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error });
      expect(createTypedClient).not.toHaveBeenCalled();
      expect(searchSongsWithAI).not.toHaveBeenCalled();
    });
  });

  it('looks for no exercise and no other entry that has no recording', async () => {
    const { calls } = useDatabase({ songs: [{ data: [] }] });
    await sync();
    expect(calls('songs', 'or')).toEqual([['category.is.null,category.not.in.(Ćwiczenia,Inne)']]);
  });

  it('syncs songs successfully', async () => {
    const song1 = { id: '1', title: 'Song 1', author: 'Artist 1' };
    const song2 = { id: '2', title: 'Song 2', author: 'Artist 2' };
    const { calls } = useDatabase({ songs: [{ data: [song1, song2] }, { data: null }] });

    // Song 1 gets a high-confidence AI match (>= 85) so it's updated directly.
    // Song 2 gets no match at all, so it's skipped.
    (searchSongsWithAI as jest.Mock).mockResolvedValue([
      {
        song: song1,
        match: {
          confidence: 90,
          found: true,
          track: {
            external_urls: { spotify: 'https://spotify.com/track/1' },
            duration_ms: 200000,
            artists: [{ name: 'Artist 1' }],
            album: {
              release_date: '2023-01-01',
              images: [{ url: 'https://image.url/1' }],
            },
          },
          searchQuery: 'Song 1 Artist 1',
          reasoning: 'High confidence match',
          suggestions: [],
        },
        executionTime: 500,
        queriesUsed: 1,
      },
      {
        song: song2,
        match: {
          confidence: 0,
          found: false,
          track: undefined,
          searchQuery: 'Song 2 Artist 2',
          reasoning: 'No matches found in Spotify',
          suggestions: [],
        },
        executionTime: 300,
        queriesUsed: 3,
      },
    ]);

    const res = await sync();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.total).toBe(2);
    expect(data.updated).toBe(1);
    expect(data.skipped).toBe(1);
    expect(searchSongsWithAI).toHaveBeenCalledTimes(1);
    expect(calls('songs', 'update')).toHaveLength(1);
    expect(calls('songs', 'update')[0][0]).toEqual(
      expect.objectContaining({ cover_image_url: 'https://image.url/1' })
    );
  });
});
