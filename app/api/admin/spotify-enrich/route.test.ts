/**
 * @jest-environment node
 */
import { POST } from './route';
import { enrichTempo } from './helpers';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('./helpers', () => ({ enrichTempo: jest.fn(), enrichCategory: jest.fn() }));

const enrich = (body: unknown = { type: 'tempo' }) =>
  POST(
    new Request('http://localhost/api/admin/spotify-enrich', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

describe('POST /api/admin/spotify-enrich', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('role table: admin only', () => {
    expectRoleTable(() => enrich(), { allowed: ['admin'], mutating: true });

    it('does no enrichment for a refused caller', async () => {
      callAs('teacher');
      await enrich();
      expect(enrichTempo).not.toHaveBeenCalled();
    });
  });
});
