/**
 * @jest-environment node
 */
import { POST, DELETE } from './route';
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
