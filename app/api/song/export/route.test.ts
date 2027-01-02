/**
 * @jest-environment node
 *
 * GET /api/song/export: who is refused. What an admin gets is tested on the real
 * database in `route.rls.test.ts`.
 */
import { expectRoleTable } from '@/lib/testing/api-auth-as';
import { GET } from './route';

jest.mock('next/server', () => jest.requireActual('next/server'));
jest.mock('@/lib/auth/api-auth', () => ({ authenticateRequest: jest.fn() }));
jest.mock('@/lib/auth/loadAuthedProfile', () => ({
  ...jest.requireActual('@/lib/auth/loadAuthedProfile'),
  loadAuthedProfile: jest.fn(),
}));

describe('GET /api/song/export — role table: admin only, session only', () => {
  expectRoleTable(
    async () =>
      GET(new (await import('next/server')).NextRequest('http://localhost/api/song/export')),
    { allowed: ['admin'] }
  );
});
