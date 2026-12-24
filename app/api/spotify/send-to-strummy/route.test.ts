/**
 * @jest-environment node
 */
import { POST } from './route';
import { getCurrentlyPlaying } from '@/lib/spotify-user';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/spotify', () => ({ getTrack: jest.fn(), getAudioFeatures: jest.fn() }));
jest.mock('@/lib/spotify-user', () => ({ getCurrentlyPlaying: jest.fn() }));

const send = () =>
  POST(new Request('http://localhost/api/spotify/send-to-strummy', { method: 'POST' }));

describe('POST /api/spotify/send-to-strummy', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getCurrentlyPlaying).mockResolvedValue(null);
  });

  describe('role table: admin and teacher, API key accepted', () => {
    expectRoleTable(send, { allowed: ['admin', 'teacher'], apiKey: true, mutating: true });

    it('does not read Spotify for a refused caller', async () => {
      callAs('student');
      await send();
      expect(getCurrentlyPlaying).not.toHaveBeenCalled();
    });
  });

  it.each(['admin', 'teacher', 'api-key-admin', 'api-key-teacher'] as const)(
    'reaches the handler for %s (404: nothing is playing)',
    async (caller) => {
      callAs(caller);
      const response = await send();
      expect(response.status).toBe(404);
      expect(getCurrentlyPlaying).toHaveBeenCalledTimes(1);
    }
  );

  it('answers a Spotify failure with fixed text', async () => {
    callAs('teacher');
    jest.mocked(getCurrentlyPlaying).mockRejectedValue(new Error('upstream detail 123'));
    const response = await send();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Spotify request failed' });
  });
});
