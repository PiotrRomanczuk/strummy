/**
 * @jest-environment node
 */
import { GET } from './route';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));

const SONG_ID = '123e4567-e89b-12d3-a456-426614174000';

const getMatch = (songId = SONG_ID) =>
  GET(new Request(`http://localhost/api/spotify/matches/${songId}`), {
    params: Promise.resolve({ songId }),
  });

describe('GET /api/spotify/matches/[songId]', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('role table: admin only', () => {
    expectRoleTable(() => getMatch(), { allowed: ['admin'] });
  });

  it('lets an admin through to the handler: a song id that is not a uuid is a 400', async () => {
    const response = await getMatch('1;drop table songs');
    expect(response.status).toBe(400);
  });
});
