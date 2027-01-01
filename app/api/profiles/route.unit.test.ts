/**
 * @jest-environment node
 *
 * Which gate GET /api/profiles asks for. What an admin reads, and that a
 * teacher or student is refused, runs on the real database in
 * route.rls.test.ts — no Supabase client is faked here.
 */
import { GET } from './route';
import { withApiAuth } from '@/lib/auth/withApiAuth';

jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: jest.fn(async () => Response.json({ error: 'Forbidden' }, { status: 403 })),
}));

describe('GET /api/profiles — gate', () => {
  it('lists every profile, so only an admin may call it', async () => {
    const response = await GET(new Request('http://localhost/api/profiles'));

    expect((withApiAuth as jest.Mock).mock.calls[0][1]).toEqual({ requiredRole: 'admin' });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: 'Forbidden' });
  });
});
