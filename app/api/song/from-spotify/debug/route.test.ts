/**
 * @jest-environment node
 */
import { GET } from './route';
import { isProductionRuntime } from '@/lib/config/runtime';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/spotify', () => ({ getTrack: jest.fn(), getAudioFeatures: jest.fn() }));
jest.mock('@/lib/config/runtime', () => ({ isProductionRuntime: jest.fn(() => false) }));

const debug = (query = '') =>
  GET(new Request(`http://localhost/api/song/from-spotify/debug${query}`));

describe('GET /api/song/from-spotify/debug', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(isProductionRuntime).mockReturnValue(false);
    callAs('admin');
  });

  describe('role table: admin only, session only', () => {
    expectRoleTable(() => debug(), { allowed: ['admin'] });
  });

  it('reaches the handler for an admin (400 without a url)', async () => {
    const response = await debug();
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'url query parameter is required' });
  });

  it('answers 404 in a production build, even for an admin', async () => {
    jest.mocked(isProductionRuntime).mockReturnValue(true);
    const response = await debug('?url=https://open.spotify.com/track/3n3Ppam7vgaVa1iaRUc9Lp');
    expect(response.status).toBe(404);
  });

  it('still answers 401 to a visitor in a production build', async () => {
    jest.mocked(isProductionRuntime).mockReturnValue(true);
    callAs('anonymous');
    const response = await debug('?url=https://open.spotify.com/track/3n3Ppam7vgaVa1iaRUc9Lp');
    expect(response.status).toBe(401);
  });
});
