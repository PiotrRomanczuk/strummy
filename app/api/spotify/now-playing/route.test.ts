/**
 * @jest-environment node
 */
import { GET } from './route';
import { getCurrentlyPlaying } from '@/lib/spotify-user';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/spotify-user', () => ({ getCurrentlyPlaying: jest.fn() }));

const nowPlaying = () => GET(new Request('http://localhost/api/spotify/now-playing'));

describe('GET /api/spotify/now-playing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('role table: admin only', () => {
    expectRoleTable(nowPlaying, { allowed: ['admin'] });

    it('does not call Spotify for a refused caller', async () => {
      callAs('teacher');
      await nowPlaying();
      expect(getCurrentlyPlaying).not.toHaveBeenCalled();
    });
  });

  it('returns the playing track for an admin', async () => {
    jest.mocked(getCurrentlyPlaying).mockResolvedValue({ id: 't1', title: 'Song' } as never);
    const response = await nowPlaying();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ playing: true, track: { id: 't1', title: 'Song' } });
  });

  it('answers a Spotify failure with fixed text', async () => {
    jest.mocked(getCurrentlyPlaying).mockRejectedValue(new Error('token abc123 expired'));
    const response = await nowPlaying();
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: 'Spotify request failed' });
  });
});
