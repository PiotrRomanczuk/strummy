/**
 * @jest-environment node
 */
import { POST } from './route';
import { getCurrentlyPlaying } from '@/lib/spotify-user';
import { logShortcutImport } from './import-log';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/spotify', () => ({ getTrack: jest.fn(), getAudioFeatures: jest.fn() }));
jest.mock('@/lib/spotify-user', () => ({ getCurrentlyPlaying: jest.fn() }));
// The rows of a saved and a duplicate song are read back in route.rls.test.ts.
jest.mock('./import-log', () => ({ logShortcutImport: jest.fn() }));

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
    it.each([
      ['api-key-admin', 'shortcut'],
      ['admin', 'api'],
    ] as const)('writes a failed attempt of %s as source %s', async (caller, source) => {
      callAs(caller);

      await send();

      expect(logShortcutImport).toHaveBeenCalledWith(
        expect.objectContaining({
          source,
          status: 'error',
          http_status: 404,
          error_message: 'Nothing is playing on Spotify right now',
          user_id: expect.any(String),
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
