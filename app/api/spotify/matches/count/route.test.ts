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

// The refusals come from the wrapper before the handler opens a database client.
describe('GET /api/spotify/matches/count', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('role table: admin only', () => {
    expectRoleTable(() => GET(new Request('http://localhost/api/spotify/matches/count')), {
      allowed: ['admin'],
    });
  });
});
