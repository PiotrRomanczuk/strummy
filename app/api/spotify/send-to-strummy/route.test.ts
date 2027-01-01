/**
 * @jest-environment node
 */
import { POST } from './route';
import { getCurrentlyPlaying } from '@/lib/spotify-user';
import { getTrack } from '@/lib/spotify';
import { logShortcutImport } from '@/lib/services/shortcut-import-log';
import { createAdminClient } from '@/lib/supabase/admin';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/spotify', () => ({ getTrack: jest.fn(), getAudioFeatures: jest.fn() }));
jest.mock('@/lib/spotify-user', () => ({ getCurrentlyPlaying: jest.fn() }));
jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));
jest.mock('@/lib/services/shortcut-import-log', () => ({ logShortcutImport: jest.fn() }));

const send = () =>
  POST(new Request('http://localhost/api/spotify/send-to-strummy', { method: 'POST' }));

describe('POST /api/spotify/send-to-strummy', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getCurrentlyPlaying).mockResolvedValue(null);
  });

  describe('role table: admin only, API key accepted', () => {
    expectRoleTable(send, { allowed: ['admin'], apiKey: true, mutating: true });

    it("refuses a teacher's API key", async () => {
      callAs('api-key-teacher');
      expect((await send()).status).toBe(403);
    });

    it.each(['student', 'teacher', 'api-key-teacher'] as const)(
      'does not read Spotify for %s',
      async (caller) => {
        callAs(caller);
        await send();
        expect(getCurrentlyPlaying).not.toHaveBeenCalled();
      }
    );
  });

  it.each(['admin', 'api-key-admin'] as const)(
    'reaches the handler for %s (404: nothing is playing)',
    async (caller) => {
      callAs(caller);
      const response = await send();
      expect(response.status).toBe(404);
      expect(getCurrentlyPlaying).toHaveBeenCalledTimes(1);
    }
  );

  it('answers a Spotify failure with fixed text', async () => {
    callAs('admin');
    jest.mocked(getCurrentlyPlaying).mockRejectedValue(new Error('upstream detail 123'));
    const response = await send();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Spotify request failed' });
  });

  describe('import log', () => {
    const playing = { id: 'trk-1', title: 'Blackbird', artist: 'The Beatles' };
    const about = { spotify_track_id: 'trk-1', song_title: 'Blackbird' };

    const songInsertAnswers = (result: unknown) =>
      jest.mocked(createAdminClient).mockReturnValue({
        from: () => ({ insert: () => ({ select: () => ({ single: async () => result }) }) }),
      } as never);

    beforeEach(() => {
      jest.mocked(getCurrentlyPlaying).mockResolvedValue(playing as never);
      jest.mocked(getTrack).mockResolvedValue({
        id: 'trk-1',
        name: 'Blackbird',
        artists: [{ id: 'a1', name: 'The Beatles' }],
        album: { name: 'White', images: [], release_date: '1968-11-22' },
        duration_ms: 138000,
        external_urls: { spotify: 'https://open.spotify.com/track/trk-1' },
      } as never);
    });

    it.each([
      ['api-key-admin', 'shortcut'],
      ['admin', 'api'],
    ] as const)('writes the added song for %s as source %s', async (caller, source) => {
      callAs(caller);
      songInsertAnswers({ data: { id: 'song-1' }, error: null });

      expect((await send()).status).toBe(201);

      expect(logShortcutImport).toHaveBeenCalledWith(
        expect.objectContaining({
          ...about,
          source,
          status: 'success',
          http_status: 201,
          song_id: 'song-1',
          error_message: null,
          user_id: expect.any(String),
        })
      );
    });

    it('writes a duplicate', async () => {
      callAs('api-key-admin');
      songInsertAnswers({ data: null, error: { code: '23505' } });

      expect((await send()).status).toBe(409);

      expect(logShortcutImport).toHaveBeenCalledWith(
        expect.objectContaining({ ...about, status: 'duplicate', http_status: 409 })
      );
    });

    it('writes a failure with the fixed text, not the database message', async () => {
      callAs('api-key-admin');
      songInsertAnswers({ data: null, error: { code: '23514', message: 'internal detail' } });

      expect((await send()).status).toBe(500);

      expect(logShortcutImport).toHaveBeenCalledWith(
        expect.objectContaining({
          ...about,
          status: 'error',
          error_message: 'Failed to save the song',
        })
      );
    });

    it('writes nothing for a refused caller', async () => {
      callAs('teacher');
      await send();
      expect(logShortcutImport).not.toHaveBeenCalled();
    });
  });
});
