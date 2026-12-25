/**
 * @jest-environment node
 *
 * Which gate GET /api/teacher/students asks for. That a teacher gets only
 * their own students runs on the real database in route.rls.test.ts — no
 * Supabase client is faked here.
 */
import { GET } from './route';
import { withApiAuth } from '@/lib/auth/withApiAuth';

jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: jest.fn(async () => Response.json({ error: 'Unauthorized' }, { status: 401 })),
}));

describe('GET /api/teacher/students — gate', () => {
  it('needs the teacher role and passes the refusal through', async () => {
    const response = await GET(new Request('http://localhost/api/teacher/students'));

    expect((withApiAuth as jest.Mock).mock.calls[0][1]).toEqual({ requiredRole: 'teacher' });
    expect(response.status).toBe(401);
  });
});
