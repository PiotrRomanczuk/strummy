/**
 * @jest-environment node
 */
import { POST, DELETE } from './route';
import { searchSongsWithAI } from '@/lib/services/enhanced-spotify-search';
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';

jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));
jest.mock('@/lib/services/enhanced-spotify-search', () => ({ searchSongsWithAI: jest.fn() }));

const start = () =>
  POST(
    new Request('http://localhost/api/spotify/sync/stream', {
      method: 'POST',
      body: JSON.stringify({}),
    })
  );
const cancel = (syncId = 'x') =>
  DELETE(
    new Request(`http://localhost/api/spotify/sync/stream?syncId=${syncId}`, { method: 'DELETE' })
  );

describe('/api/spotify/sync/stream', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    callAs('admin');
  });

  describe('POST role table: admin only', () => {
    expectRoleTable(start, { allowed: ['admin'], mutating: true });
  });

  describe('DELETE role table: admin only', () => {
    expectRoleTable(() => cancel(), { allowed: ['admin'], mutating: true });
  });

  describe.each(['false', 'true'])('POST by a demo account, DEMO_WRITES_ENABLED=%s', (writes) => {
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
      const res = await start();
      expect(res.status).toBe(403);
      await expect(res.json()).resolves.toEqual({ error });
      expect(searchSongsWithAI).not.toHaveBeenCalled();
    });
  });

  it('refuses a student without matching anything', async () => {
    callAs('student');
    expect((await start()).status).toBe(403);
    expect(searchSongsWithAI).not.toHaveBeenCalled();
  });

  it('answers 404 when an admin cancels a sync that is not theirs', async () => {
    expect((await cancel('someone-else-1')).status).toBe(404);
  });

  it('answers 400 when the sync id is missing', async () => {
    const response = await DELETE(
      new Request('http://localhost/api/spotify/sync/stream', { method: 'DELETE' })
    );
    expect(response.status).toBe(400);
  });
});
