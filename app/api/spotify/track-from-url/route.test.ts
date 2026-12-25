/**
 * @jest-environment node
 */
import { GET } from './route';
import { getTrack } from '@/lib/spotify';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/spotify', () => ({ getTrack: jest.fn() }));

const URL_OF_TRACK = 'https://open.spotify.com/track/3n3Ppam7vgaVa1iaRUc9Lp';
const fromUrl = (url = URL_OF_TRACK) =>
  GET(new Request(`http://localhost/api/spotify/track-from-url?url=${encodeURIComponent(url)}`));

describe('GET /api/spotify/track-from-url', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('teacher');
  });

  describe('role table: admin and teacher', () => {
    expectRoleTable(() => fromUrl(), { allowed: ['admin', 'teacher'] });
  });

  it.each(['admin', 'teacher'] as const)('returns the track for a %s', async (caller) => {
    callAs(caller);
    jest.mocked(getTrack).mockResolvedValue({
      id: '3n3Ppam7vgaVa1iaRUc9Lp',
      name: 'Wonderwall',
      artists: [{ name: 'Oasis' }],
      album: { name: 'Morning Glory', images: [{ url: 'cover' }], release_date: '1995-10-02' },
      external_urls: { spotify: URL_OF_TRACK },
    } as never);

    const response = await fromUrl();

    expect(response.status).toBe(200);
    expect((await response.json()).track).toMatchObject({ name: 'Wonderwall', artist: 'Oasis' });
  });

  it('answers 400 for a URL with no track id', async () => {
    expect((await fromUrl('https://example.com/nothing')).status).toBe(400);
  });
});
