/**
 * @jest-environment node
 */
import { GET } from './route';
import { createClient } from '@/lib/supabase/server';
import { withApiAuth } from '@/lib/auth/withApiAuth';

// Mock dependencies
jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(),
}));

// The gate's own behaviour is tested in lib/auth; here it either refuses
// (as the real one would) or admits an admin.
let mockRefusal: { error: string; status: number } | null = null;
jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: jest.fn(
    async (request: Request, _options: unknown, handler: (a: unknown, r: Request) => unknown) =>
      mockRefusal
        ? Response.json({ error: mockRefusal.error }, { status: mockRefusal.status })
        : handler({ user: { id: 'admin1' }, profileId: 'admin1' }, request)
  ),
}));

const request = () => new Request('http://localhost/api/admin/users');

describe('Admin Users API', () => {
  const mockSupabase = {
    from: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockRefusal = null;
    (createClient as jest.Mock).mockResolvedValue(mockSupabase);
  });

  it('asks the gate for the admin role', async () => {
    mockRefusal = { error: 'Unauthorized', status: 401 };
    await GET(request());
    expect((withApiAuth as jest.Mock).mock.calls[0][1]).toEqual({ requiredRole: 'admin' });
  });

  it.each([
    [401, 'Unauthorized'],
    [403, 'Forbidden'],
  ])('passes the gate refusal through (%i) without reading profiles', async (status, error) => {
    mockRefusal = { error, status };
    const res = await GET(request());
    expect(res.status).toBe(status);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('returns users list if admin', async () => {
    mockSupabase.from.mockReturnValue({
      select: jest.fn().mockReturnValue({
        order: jest.fn().mockResolvedValue({
          data: [
            {
              id: 'u1',
              full_name: 'User 1',
              is_admin: false,
              is_teacher: false,
              is_student: true,
            },
          ],
          error: null,
        }),
      }),
    });

    const res = await GET(request());
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.users).toHaveLength(1);
    expect(data.users[0].is_student).toBe(true);
  });

  it('handles database error fetching users', async () => {
    mockSupabase.from.mockReturnValue({
      select: jest.fn().mockReturnValue({
        order: jest.fn().mockResolvedValue({
          data: null,
          error: { message: 'DB Error' },
        }),
      }),
    });

    const res = await GET(request());
    expect(res.status).toBe(500);
  });
});
