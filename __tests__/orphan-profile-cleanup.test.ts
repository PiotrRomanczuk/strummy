import { createShadowUser } from '@/app/dashboard/actions';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';

/**
 * createShadowUser used to "clean up" a profile that already held the address:
 * it re-addressed that profile, moved its lessons and assignments to a new id
 * and deleted it. It must never touch an existing profile now: the address is
 * refused and nothing is written (OpenProject #3021).
 */

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(),
}));

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(),
}));

// The caller (a teacher) as the action gate reads it.
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: jest.fn().mockResolvedValue({
    user: { id: 'teacher-auth' },
    profileId: 'teacher-profile',
    isAdmin: false,
    isTeacher: true,
    isStudent: false,
    isParent: false,
    isDevelopment: false,
  }),
}));

jest.mock('@/lib/services/profile-email-lookup', () => ({
  ...jest.requireActual('@/lib/services/profile-email-lookup'),
  findProfileByEmail: jest.fn(),
}));

describe('createShadowUser and an address an existing profile holds', () => {
  const mockSupabase = {
    auth: { getUser: jest.fn() },
    // The caller (must be admin/teacher) is read on this cookie-bound client.
    from: jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        eq: jest.fn().mockReturnValue({
          single: jest.fn().mockResolvedValue({
            data: { id: 'teacher-profile', is_admin: false, is_teacher: true },
            error: null,
          }),
        }),
      }),
    }),
  };

  const writes = {
    insert: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  const mockAdminSupabase = {
    from: jest.fn(() => writes),
    rpc: jest.fn(),
    auth: {
      admin: { listUsers: jest.fn(), generateLink: jest.fn(), createUser: jest.fn() },
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (createClient as jest.Mock).mockResolvedValue(mockSupabase);
    (createAdminClient as jest.Mock).mockReturnValue(mockAdminSupabase);
    mockSupabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'teacher-auth' } } });
    (findProfileByEmail as jest.Mock).mockResolvedValue({
      id: 'existing-profile-id',
      is_student: true,
      is_parent: false,
    });
  });

  it('refuses, and the existing profile and its data are not modified', async () => {
    await expect(createShadowUser('Orphan@Example.com')).rejects.toThrow(
      'A profile with this email address already exists'
    );

    expect(findProfileByEmail).toHaveBeenCalledWith(mockAdminSupabase, 'orphan@example.com');
    for (const write of Object.values(writes)) expect(write).not.toHaveBeenCalled();
    expect(mockAdminSupabase.from).not.toHaveBeenCalledWith('lessons');
    expect(mockAdminSupabase.from).not.toHaveBeenCalledWith('assignments');
    expect(mockAdminSupabase.rpc).not.toHaveBeenCalled();
    expect(mockAdminSupabase.auth.admin.generateLink).not.toHaveBeenCalled();
    expect(mockAdminSupabase.auth.admin.createUser).not.toHaveBeenCalled();
  });
});
