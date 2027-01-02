/**
 * @jest-environment node
 *
 * GET /api/song/stats: who is refused. Who is let in, by session and by API key,
 * is tested on the real database in `route.rls.test.ts`.
 */
import { callAs, expectRoleTable } from '@/lib/testing/api-auth-as';
import { GET } from './route';

jest.mock('next/server', () => jest.requireActual('next/server'));
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));

const stats = () => GET(new Request('http://localhost/api/song/stats'));

describe('GET /api/song/stats — role table: admin only, API key accepted', () => {
  expectRoleTable(stats, { allowed: ['admin'], apiKey: true });

  it('refuses the API key of a teacher with 403', async () => {
    callAs('api-key-teacher');
    expect((await stats()).status).toBe(403);
  });
});
