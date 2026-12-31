/**
 * Dashboard Server Actions Security Tests
 *
 * CRITICAL: Tests authorization for user invite and shadow user creation.
 * These functions were previously vulnerable to privilege escalation.
 *
 * Tests:
 * - inviteUser() - Only admins can invite users
 * - createShadowUser() - Only teachers/admins can create shadow users
 *
 * @see app/dashboard/actions.ts
 */

import {
  inviteUser,
  createShadowUser,
  sendUserInvite,
  inviteShadowUser,
} from '../../dashboard/actions';

// Mock createClient
const mockGetUser = jest.fn();
const mockSelect = jest.fn();
const mockEq = jest.fn();
const mockSingle = jest.fn();
const mockFrom = jest.fn();
const mockRlsUpdate = jest.fn();
const mockRlsUpdateEq = jest.fn();
// inviteShadowUser's `.update({...}).eq('id', ...).eq('is_shadow', true)` —
// tests override via mockRlsUpdateResult.mockResolvedValueOnce(...) to simulate failure.
const mockRlsUpdateResult = jest.fn(() => Promise.resolve({ error: null }));
// profiles_signed_in: ids that have signed in AND hold a credential. Default: none.
const mockRpc = jest.fn((_fn: string, _args: unknown): Promise<{ data: unknown; error: unknown }> =>
  Promise.resolve({ data: [], error: null })
);

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() =>
    Promise.resolve({
      auth: {
        getUser: () => mockGetUser(),
      },
      rpc: (fn: string, args: unknown) => mockRpc(fn, args),
      from: (table: string) => {
        mockFrom(table);
        return {
          select: (fields: string) => {
            mockSelect(fields);
            return {
              eq: (field: string, value: string) => {
                mockEq(field, value);
                return {
                  single: () => mockSingle(),
                };
              },
            };
          },
          update: (data: unknown) => {
            mockRlsUpdate(data);
            return {
              eq: (field1: string, value1: string) => {
                mockRlsUpdateEq(field1, value1);
                return {
                  eq: (field2: string, value2: string) => {
                    mockRlsUpdateEq(field2, value2);
                    return mockRlsUpdateResult();
                  },
                };
              },
            };
          },
        };
      },
    })
  ),
}));

// The action gate (lib/auth/action-auth.ts) reads the caller through
// getUserWithRolesSSR. Here the caller's session and profile row come from the
// same mockGetUser / mockSingle the tests set, so each case states one caller.
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: async () => {
    const empty = { user: null, profileId: '', isAdmin: false, isTeacher: false };
    const flags = { isStudent: false, isParent: false, isDevelopment: false };
    const {
      data: { user },
    } = await mockGetUser();
    if (!user) return { ...empty, ...flags };
    const { data: row } = await mockSingle();
    if (!row) return { ...empty, ...flags, user };
    return {
      ...flags,
      user,
      profileId: row.id ?? `profile-of-${user.id}`,
      isAdmin: Boolean(row.is_admin),
      isTeacher: Boolean(row.is_teacher),
    };
  },
}));

// Mock createAdminClient
const mockAdminListUsers = jest.fn();
const mockAdminInviteUserByEmail = jest.fn();
const mockAdminUpdate = jest.fn();
const mockAdminEq = jest.fn();
const mockAdminGenerateLink = jest.fn();
const mockAdminCreateUser = jest.fn();
const mockAdminUpdateUserById = jest.fn().mockResolvedValue({ data: {}, error: null });
// Default: an invited-but-never-signed-in auth user (last_sign_in_at null).
const mockAdminGetUserById = jest.fn(() =>
  Promise.resolve({ data: { user: { last_sign_in_at: null } }, error: null })
);
const mockAdminUpsert = jest.fn();
const mockAdminSelect = jest.fn();
const mockAdminSelectEq = jest.fn();
// `authUserId` (auth.users id-space) is distinct from `profiles.id` post-rebuild.
// Default resolves the invited user's PROFILE id — tests can override via
// mockAdminProfileSingle.mockResolvedValueOnce(...) to simulate lookup failure.
const INVITED_PROFILE_ID = 'invited-profile-id-distinct-from-auth-id';
const mockAdminProfileSingle = jest.fn(() =>
  Promise.resolve({ data: { id: INVITED_PROFILE_ID }, error: null })
);

// The profile (with its account) that inviteUser finds by address. Default: none.
const mockAccountByEmail = jest.fn((): Promise<{ data: unknown; error: unknown }> =>
  Promise.resolve({ data: null, error: null })
);

const mockResetPasswordForEmail = jest.fn(
  (_email: string, _opts: unknown): Promise<{ error: unknown }> => Promise.resolve({ error: null })
);

const mockAdminDelete = jest.fn();
const mockAdminInsert = jest.fn();
const mockAdminInsertSingle = jest.fn(() =>
  Promise.resolve({ data: { id: 'new-shadow-profile-id' } as unknown, error: null as unknown })
);
// What a bare awaited `insert(row)` resolves to (the shadow profile insert
// does not chain `.select()`: the id is made before the insert).
const mockAdminInsertResult = jest.fn(() => ({ error: null as unknown }));
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const mockAdminRpc = jest.fn((_fn: string, _args: unknown) => Promise.resolve({ error: null }));

// The shadow-profile address lookup and the teacher–student relation are the
// database's answers; here they are faked per test (the real ones run on the
// dev stack in the *.rls.test.ts suites).
const mockFindProfileByEmail = jest.fn();
jest.mock('@/lib/services/profile-email-lookup', () => ({
  ...jest.requireActual('@/lib/services/profile-email-lookup'),
  findProfileByEmail: (...args: unknown[]) => mockFindProfileByEmail(...args),
}));
const mockCanActOnStudent = jest.fn();
const mockGetTeacherStudentIds = jest.fn();
jest.mock('@/lib/access/teacher-student-check', () => ({
  canActOnStudent: (...args: unknown[]) => mockCanActOnStudent(...args),
  getTeacherStudentIds: (...args: unknown[]) => mockGetTeacherStudentIds(...args),
}));

const mockIsDeactivatedInvitee = jest.fn();
jest.mock('@/lib/auth/deactivated-invitee', () => ({
  isDeactivatedInvitee: (...args: unknown[]) => mockIsDeactivatedInvitee(...args),
}));

beforeEach(() => {
  mockIsDeactivatedInvitee.mockResolvedValue(false);
  mockFindProfileByEmail.mockResolvedValue(null);
  mockCanActOnStudent.mockResolvedValue(true);
  mockGetTeacherStudentIds.mockResolvedValue([]);
});

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(() => ({
    rpc: (fn: string, args: unknown) => mockAdminRpc(fn, args),
    auth: {
      resetPasswordForEmail: (email: string, opts: unknown) =>
        mockResetPasswordForEmail(email, opts),
      admin: {
        listUsers: () => mockAdminListUsers(),
        inviteUserByEmail: (...args: [string, unknown?]) => mockAdminInviteUserByEmail(...args),
        generateLink: (options: unknown) => mockAdminGenerateLink(options),
        createUser: (options: unknown) => mockAdminCreateUser(options),
        updateUserById: (userId: string, data: unknown) => mockAdminUpdateUserById(userId, data),
        getUserById: (userId: string) => mockAdminGetUserById(userId),
      },
    },
    from: (_table: string) => ({
      update: (data: unknown) => {
        mockAdminUpdate(data);
        return {
          eq: (field: string, value: string) => {
            mockAdminEq(field, value);
            return Promise.resolve({ error: null });
          },
        };
      },
      upsert: (data: unknown, options?: unknown) => {
        mockAdminUpsert(data, options);
        return Promise.resolve({ error: null });
      },
      delete: () => {
        mockAdminDelete();
        return { eq: () => Promise.resolve({ error: null }) };
      },
      insert: (row: unknown) => {
        mockAdminInsert(row);
        // Awaitable on its own, and still chainable with `.select().single()`.
        return Object.assign(Promise.resolve(mockAdminInsertResult()), {
          select: () => ({ single: () => mockAdminInsertSingle() }),
        });
      },
      select: (fields: string) => {
        mockAdminSelect(fields);
        return {
          eq: (field: string, value: string) => {
            mockAdminSelectEq(field, value);
            return {
              single: () => mockAdminProfileSingle(),
              maybeSingle: () => mockAccountByEmail(),
            };
          },
        };
      },
    }),
  })),
}));

// Mock google modules
jest.mock('@/lib/google', () => ({
  getGoogleOAuth2Client: jest.fn(),
}));

jest.mock('googleapis', () => ({
  google: {
    calendar: jest.fn(),
  },
  calendar_v3: {},
}));

describe('inviteUser - Authorization Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should allow admin to invite student', async () => {
    const adminId = '123e4567-e89b-12d3-a456-426614174000';
    mockGetUser.mockResolvedValue({
      data: { user: { id: adminId, email: 'admin@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: { is_admin: true },
    });

    mockAdminInviteUserByEmail.mockResolvedValue({
      data: { user: { id: 'new-student-id' } },
      error: null,
    });

    const result = await inviteUser('student@example.com', 'New Student', 'student');

    expect(result.success).toBe(true);
    // The invitee chooses a password on first sign-in (#3732), on the page the
    // link leads to: without redirectTo it opened the site root.
    expect(mockAdminInviteUserByEmail).toHaveBeenCalledWith('student@example.com', {
      redirectTo: expect.stringMatching(/^https?:\/\/[^/]+\/accept-invitation$/),
      data: expect.objectContaining({ password_pending: true }),
    });
    // The caller's own profile is resolved by the action gate (loadAuthedProfile,
    // by `user_id`), covered in lib/auth/action-auth.unit.test.ts.
    // The role/profile update must target the resolved PROFILE id, not the
    // freshly-minted auth id — otherwise it silently matches 0 rows.
    expect(mockAdminSelectEq).toHaveBeenCalledWith('user_id', 'new-student-id');
    expect(mockAdminEq).toHaveBeenCalledWith('id', INVITED_PROFILE_ID);
  });

  it('should allow admin to invite teacher', async () => {
    const adminId = '123e4567-e89b-12d3-a456-426614174000';
    mockGetUser.mockResolvedValue({
      data: { user: { id: adminId, email: 'admin@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: { is_admin: true },
    });

    mockAdminInviteUserByEmail.mockResolvedValue({
      data: { user: { id: 'new-teacher-id' } },
      error: null,
    });

    const result = await inviteUser('teacher@example.com', 'New Teacher', 'teacher');

    expect(result.success).toBe(true);
  });

  it('should allow admin to invite admin', async () => {
    const adminId = '123e4567-e89b-12d3-a456-426614174000';
    mockGetUser.mockResolvedValue({
      data: { user: { id: adminId, email: 'admin@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: { is_admin: true },
    });

    mockAdminInviteUserByEmail.mockResolvedValue({
      data: { user: { id: 'new-admin-id' } },
      error: null,
    });

    const result = await inviteUser('newadmin@example.com', 'New Admin', 'admin');

    expect(result.success).toBe(true);
    // The other flags are left as the waiting profile has them (#4063).
    const [written] = mockAdminUpdate.mock.calls[0];
    expect(written).toMatchObject({ is_admin: true });
    expect(written).not.toHaveProperty('is_student');
    expect(written).not.toHaveProperty('is_teacher');
  });

  it('should reject teacher attempting to invite users', async () => {
    const teacherId = '223e4567-e89b-12d3-a456-426614174001';
    mockGetUser.mockResolvedValue({
      data: { user: { id: teacherId, email: 'teacher@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: { is_admin: false },
    });

    await expect(inviteUser('student@example.com', 'New Student', 'student')).rejects.toThrow(
      'Unauthorized: Only admins can invite users'
    );

    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('should reject student attempting to invite users', async () => {
    const studentId = '323e4567-e89b-12d3-a456-426614174002';
    mockGetUser.mockResolvedValue({
      data: { user: { id: studentId, email: 'student@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: { is_admin: false },
    });

    await expect(inviteUser('friend@example.com', 'Friend', 'student')).rejects.toThrow(
      'Unauthorized: Only admins can invite users'
    );

    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('should reject unauthenticated requests', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
    });

    await expect(inviteUser('student@example.com', 'New Student', 'student')).rejects.toThrow(
      'Unauthorized: Authentication required'
    );

    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('should reject when profile lookup fails', async () => {
    const userId = '423e4567-e89b-12d3-a456-426614174003';
    mockGetUser.mockResolvedValue({
      data: { user: { id: userId, email: 'user@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: null,
    });

    // A session without a profile row is no caller at all for the action gate.
    await expect(inviteUser('student@example.com', 'New Student', 'student')).rejects.toThrow(
      'Unauthorized: Authentication required'
    );
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('reports that the role was not saved when the invited profile cannot be located', async () => {
    const adminId = '123e4567-e89b-12d3-a456-426614174000';
    mockGetUser.mockResolvedValue({
      data: { user: { id: adminId, email: 'admin@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: { is_admin: true },
    });

    mockAdminInviteUserByEmail.mockResolvedValue({
      data: { user: { id: 'new-orphan-auth-id' } },
      error: null,
    });

    // Simulate handle_new_user not having created the profile row yet (or a
    // lookup failure): it must be reported, not end in a silent 0-row update.
    mockAdminProfileSingle.mockResolvedValueOnce({ data: null, error: null });

    await expect(inviteUser('orphan@example.com', 'Orphan', 'student')).resolves.toEqual({
      success: false,
      error: 'roleNotSaved',
    });

    expect(mockAdminUpdate).not.toHaveBeenCalled();
  });

  it('returns a refusal for a deactivated person before reading or writing anything else', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'admin-auth' } } });
    mockSingle.mockResolvedValue({ data: { is_admin: true } });
    mockIsDeactivatedInvitee.mockResolvedValueOnce(true);

    await expect(inviteUser('off@example.com', 'Off', 'teacher')).resolves.toEqual({
      success: false,
      error: 'accountDeactivated',
    });

    expect(mockIsDeactivatedInvitee).toHaveBeenCalledWith(expect.anything(), 'off@example.com');
    expect(mockAdminSelect).not.toHaveBeenCalled();
    expect(mockAdminInsert).not.toHaveBeenCalled();
    expect(mockAdminUpdate).not.toHaveBeenCalled();
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  describe('an address that already has an account (#4053)', () => {
    beforeEach(() => {
      mockGetUser.mockResolvedValue({ data: { user: { id: 'admin-auth' } } });
      mockSingle.mockResolvedValue({ data: { is_admin: true } });
    });

    // A `once` answer that a failing case left unread must not reach the next test.
    afterEach(() => {
      mockAdminProfileSingle.mockReset();
      mockAdminProfileSingle.mockResolvedValue({ data: { id: INVITED_PROFILE_ID }, error: null });
      mockRpc.mockReset();
      mockRpc.mockResolvedValue({ data: [], error: null });
    });

    const BOSS_PROFILE = '0b1e7a11-5555-4555-8555-000000000005';
    /** The person holds the address and an account; `isActive` and the credential vary. */
    const existingBoss = ({ canSignIn = false, isActive = true } = {}) => {
      mockAccountByEmail.mockResolvedValueOnce({
        data: { id: 'boss-profile', user_id: 'boss-auth', full_name: 'Boss', phone: '1' },
        error: null,
      });
      const account = { email: 'boss@example.com', last_sign_in_at: null };
      mockAdminGetUserById.mockResolvedValueOnce({ data: { user: account }, error: null });
      mockAdminProfileSingle.mockResolvedValueOnce({
        data: { id: BOSS_PROFILE, is_active: isActive } as never,
        error: null,
      });
      if (!isActive) return;
      // What sendUserInvite reads: the profile, then whether they can sign in.
      mockAdminProfileSingle.mockResolvedValueOnce({
        data: { email: 'boss@example.com', is_shadow: false, user_id: 'boss-auth' } as never,
        error: null,
      });
      mockRpc.mockResolvedValueOnce({
        data: canSignIn ? [{ profile_id: BOSS_PROFILE }] : [],
        error: null,
      });
    };

    it('only adds the role: no other flag is written and no mail is sent', async () => {
      existingBoss({ canSignIn: true });

      await expect(inviteUser('Boss@Example.com', 'Typed', 'teacher', '2')).resolves.toEqual({
        success: true,
        userId: 'boss-auth',
        isMailSent: false,
      });

      expect(mockAdminSelectEq).toHaveBeenCalledWith('email', 'boss@example.com');
      expect(mockAdminUpdate.mock.calls).toEqual([[{ is_teacher: true }]]);
      expect(mockAdminEq).toHaveBeenCalledWith('id', 'boss-profile');
      expect(mockAdminListUsers).not.toHaveBeenCalled();
      expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
    });

    // The first mail got lost, or its link led nowhere: "Teacher invited" has to be true.
    it('sends the mail again to a person who has never been able to sign in', async () => {
      existingBoss();
      mockAdminInviteUserByEmail.mockResolvedValue({ data: {}, error: null });

      await expect(inviteUser('boss@example.com', 'Boss', 'teacher')).resolves.toEqual({
        success: true,
        userId: 'boss-auth',
        isMailSent: true,
      });

      expect(mockAdminUpdate.mock.calls).toEqual([[{ is_teacher: true }]]);
      expect(mockAdminInviteUserByEmail).toHaveBeenCalledTimes(1);
      expect(mockAdminInviteUserByEmail).toHaveBeenCalledWith(
        'boss@example.com',
        expect.objectContaining({ redirectTo: expect.stringMatching(/\/accept-invitation$/) })
      );
    });

    it('does not claim success when that mail cannot be sent', async () => {
      existingBoss();
      mockAdminInviteUserByEmail.mockResolvedValue({ data: {}, error: { message: 'smtp down' } });

      await expect(inviteUser('boss@example.com', 'Boss', 'teacher')).resolves.toEqual({
        success: false,
        error: 'roleSavedMailNotSent',
      });
    });

    it('does not write to a deactivated person', async () => {
      existingBoss({ isActive: false });

      await inviteUser('boss@example.com', 'Boss', 'teacher');
      expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
      expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
    });

    it('stops when the lookup fails instead of inviting a new person', async () => {
      mockAccountByEmail.mockResolvedValueOnce({ data: null, error: { message: 'secret' } });

      await expect(inviteUser('boss@example.com', 'Boss', 'teacher')).rejects.toThrow(
        'Failed to invite user: the address could not be checked'
      );

      expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
      expect(mockAdminUpdate).not.toHaveBeenCalled();
    });
  });
});

describe('createShadowUser - Authorization Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  /** Nothing an existing profile could be changed by, and no sign-in account. */
  function expectNoExistingProfileTouched() {
    expect(mockAdminUpdate).not.toHaveBeenCalled();
    expect(mockAdminUpsert).not.toHaveBeenCalled();
    expect(mockAdminDelete).not.toHaveBeenCalled();
    expect(mockAdminGenerateLink).not.toHaveBeenCalled();
    expect(mockAdminCreateUser).not.toHaveBeenCalled();
  }

  it('admin: inserts a shadow profile (is_shadow, no user_id) and links no teacher', async () => {
    const adminId = '123e4567-e89b-12d3-a456-426614174000';
    mockGetUser.mockResolvedValue({ data: { user: { id: adminId, email: 'admin@example.com' } } });
    mockSingle.mockResolvedValue({
      data: { id: 'admin-profile', is_admin: true, is_teacher: false },
    });

    const result = await createShadowUser('  Shadow@Example.com ');

    // The other insert is the auth_events log line (logShadowUserCreated).
    const profileRows = mockAdminInsert.mock.calls
      .map(([inserted]) => inserted as Record<string, unknown>)
      .filter((inserted) => 'is_shadow' in inserted);
    expect(profileRows).toHaveLength(1);
    const row = profileRows[0];
    // The id is made before the insert: the one returned is the one inserted.
    expect(row.id).toEqual(expect.stringMatching(UUID_PATTERN));
    expect(result).toEqual({ success: true, userId: row.id });
    expect(row).toEqual(
      expect.objectContaining({
        email: 'shadow@example.com',
        invite_email: 'shadow@example.com',
        is_shadow: true,
        is_student: true,
        is_teacher: false,
        is_admin: false,
      })
    );
    expect(row.user_id ?? null).toBeNull();
    expect(mockAdminRpc).not.toHaveBeenCalled();
    expectNoExistingProfileTouched();
  });

  it('teacher: creates the shadow profile and links it to the teacher', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'teacher-auth' } } });
    mockSingle.mockResolvedValue({
      data: { id: 'teacher-profile', is_admin: false, is_teacher: true },
    });

    const result = await createShadowUser('shadow@example.com');

    expect(result.userId).toEqual(expect.stringMatching(UUID_PATTERN));
    expect(mockAdminInsert).toHaveBeenCalledWith(
      expect.objectContaining({ is_shadow: true, id: result.userId })
    );
    expect(mockAdminRpc).toHaveBeenCalledWith('ensure_teacher_student_link', {
      p_teacher_id: 'teacher-profile',
      p_student_id: result.userId,
      p_source: 'created',
    });
    expectNoExistingProfileTouched();
  });

  it('an address a profile already holds: refused, and that profile is not modified', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'teacher-auth' } } });
    mockSingle.mockResolvedValue({
      data: { id: 'teacher-profile', is_admin: false, is_teacher: true },
    });
    mockFindProfileByEmail.mockResolvedValue({
      id: 'existing',
      is_student: true,
      is_parent: false,
    });

    await expect(createShadowUser('taken@example.com')).rejects.toThrow(
      'A profile with this email address already exists'
    );
    expect(mockAdminInsert).not.toHaveBeenCalled();
    expect(mockAdminRpc).not.toHaveBeenCalled();
    expectNoExistingProfileTouched();
  });

  it('a failed insert (e.g. a concurrent duplicate) is reported, nothing else is written', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'teacher-auth' } } });
    mockSingle.mockResolvedValue({
      data: { id: 'teacher-profile', is_admin: false, is_teacher: true },
    });
    // The profile insert is awaited directly, so its error comes from insert().
    mockAdminInsertResult.mockReturnValueOnce({
      error: { message: 'duplicate key value violates unique constraint' },
    });

    await expect(createShadowUser('race@example.com')).rejects.toThrow(
      'Failed to create the student profile'
    );
    expect(mockAdminRpc).not.toHaveBeenCalled();
    expectNoExistingProfileTouched();
  });

  it('should reject student attempting to create shadow user', async () => {
    const studentId = '323e4567-e89b-12d3-a456-426614174002';
    mockGetUser.mockResolvedValue({
      data: { user: { id: studentId, email: 'student@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: { id: 'student-profile', is_admin: false, is_teacher: false },
    });

    await expect(createShadowUser('shadow@example.com')).rejects.toThrow(
      'Unauthorized: Only teachers and admins can create shadow users'
    );

    expect(mockFindProfileByEmail).not.toHaveBeenCalled();
    expect(mockAdminInsert).not.toHaveBeenCalled();
    expect(mockAdminGenerateLink).not.toHaveBeenCalled();
    expect(mockAdminCreateUser).not.toHaveBeenCalled();
  });

  it('should reject unauthenticated requests', async () => {
    mockGetUser.mockResolvedValue({
      data: { user: null },
    });

    await expect(createShadowUser('shadow@example.com')).rejects.toThrow('Unauthorized');

    expect(mockAdminGenerateLink).not.toHaveBeenCalled();
  });

  it('should reject when profile lookup fails', async () => {
    const userId = '423e4567-e89b-12d3-a456-426614174003';
    mockGetUser.mockResolvedValue({
      data: { user: { id: userId, email: 'user@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: null,
    });

    // A session without a profile row is no caller at all for the action gate.
    await expect(createShadowUser('shadow@example.com')).rejects.toThrow('Unauthorized');
    expect(mockAdminInsert).not.toHaveBeenCalled();
  });
});

describe('Authorization Edge Cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('inviteUser - should handle null is_admin gracefully', async () => {
    const userId = '523e4567-e89b-12d3-a456-426614174004';
    mockGetUser.mockResolvedValue({
      data: { user: { id: userId, email: 'user@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: { is_admin: null },
    });

    await expect(inviteUser('student@example.com', 'Student', 'student')).rejects.toThrow(
      'Unauthorized'
    );
  });

  it('createShadowUser - should handle missing role fields', async () => {
    const userId = '623e4567-e89b-12d3-a456-426614174005';
    mockGetUser.mockResolvedValue({
      data: { user: { id: userId, email: 'user@example.com' } },
    });

    mockSingle.mockResolvedValue({
      data: {},
    });

    await expect(createShadowUser('shadow@example.com')).rejects.toThrow('Unauthorized');
  });
});

describe('sendUserInvite / inviteShadowUser - RLS regression (2026-07-30)', () => {
  const teacherId = '723e4567-e89b-12d3-a456-426614174006';
  const shadowProfileId = 'c20ae208-1111-4111-8111-000000000001';

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({
      data: { user: { id: teacherId, email: 'teacher@example.com' } },
    });
    // Caller authorization check (RLS client, profiles.user_id = auth id).
    mockSingle.mockResolvedValue({
      data: { id: 'teacher-profile', is_admin: false, is_teacher: true },
    });
    mockAdminInviteUserByEmail.mockResolvedValue({ data: {}, error: null });
  });

  it('sends an invite for an unclaimed shadow profile', async () => {
    // Regression guard for the invite-to-claim 500: the select used to include
    // `sign_in_count`, a column the July 2026 identity rebuild dropped, so
    // Postgres rejected the whole query with 42703 and the null result was
    // reported to the user as "User not found".
    mockAdminProfileSingle.mockResolvedValueOnce({
      data: {
        email: 'placeholder@shadow.internal',
        is_shadow: true,
        invite_email: 'real.student@example.com',
        user_id: null,
        full_name: 'QA Test Invitee',
      },
      error: null,
    });

    const result = await sendUserInvite(shadowProfileId);

    expect(result.success).toBe(true);
    expect(mockAdminInviteUserByEmail).toHaveBeenCalledWith(
      'real.student@example.com',
      expect.objectContaining({ redirectTo: expect.stringContaining('/accept-invitation') })
    );
  });

  it('invites a calendar-imported shadow at its real email when invite_email is empty (OP 1498)', async () => {
    mockAdminProfileSingle.mockResolvedValueOnce({
      data: {
        email: 'calendar.guest@example.com',
        is_shadow: true,
        invite_email: null,
        user_id: null,
        full_name: 'Calendar Guest',
      },
      error: null,
    });

    const result = await sendUserInvite(shadowProfileId);

    expect(result.success).toBe(true);
    expect(mockAdminInviteUserByEmail).toHaveBeenCalledWith(
      'calendar.guest@example.com',
      expect.anything()
    );
  });

  it('refuses a shadow with only a placeholder email', async () => {
    mockAdminProfileSingle.mockResolvedValueOnce({
      data: {
        email: 'shadow_0a1b2c@placeholder.com',
        is_shadow: true,
        invite_email: null,
        user_id: null,
        full_name: 'No Address',
      },
      error: null,
    });

    await expect(sendUserInvite(shadowProfileId)).rejects.toThrow('Set an invite email');
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('throws "User not found" if the admin lookup itself finds no row', async () => {
    mockAdminProfileSingle.mockResolvedValueOnce({ data: null, error: null });

    await expect(sendUserInvite(shadowProfileId)).rejects.toThrow('User not found');
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('never selects columns the identity rebuild dropped', async () => {
    // The real 42703 guard: a dropped column in the select list makes Postgres
    // reject the entire query, and the stale generated types mean `tsc` will
    // not catch it. Assert against the live schema explicitly.
    const DROPPED_COLUMNS = ['sign_in_count', 'last_sign_in_at', 'deletion_scheduled_for'];

    mockAdminProfileSingle.mockResolvedValueOnce({
      data: {
        email: 'placeholder@shadow.internal',
        is_shadow: true,
        invite_email: 'real.student@example.com',
        user_id: null,
        full_name: 'QA Test Invitee',
      },
      error: null,
    });

    await sendUserInvite(shadowProfileId);

    const selectedColumns = mockAdminSelect.mock.calls.flatMap(([fields]) =>
      String(fields)
        .split(',')
        .map((f) => f.trim())
    );
    expect(selectedColumns.length).toBeGreaterThan(0);
    for (const dropped of DROPPED_COLUMNS) {
      expect(selectedColumns).not.toContain(dropped);
    }
  });

  const claimedProfile = {
    email: 'active.student@example.com',
    is_shadow: false,
    invite_email: null,
    user_id: 'auth-user-id-distinct-from-profile-id',
    full_name: 'Already Active',
  };

  it('refuses to re-invite a user who can already sign in', async () => {
    mockAdminProfileSingle.mockResolvedValueOnce({ data: claimedProfile, error: null });
    mockRpc.mockResolvedValueOnce({ data: [{ profile_id: shadowProfileId }], error: null });

    await expect(sendUserInvite(shadowProfileId)).rejects.toThrow('already signed in');
    expect(mockRpc).toHaveBeenCalledWith('profiles_signed_in', {
      p_profile_ids: [shadowProfileId],
    });
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
    expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
  });

  // 1494: opening the invite link sets last_sign_in_at before a password exists.
  it('sends a password link to a student who opened the invite but never set a password', async () => {
    mockAdminProfileSingle.mockResolvedValueOnce({ data: claimedProfile, error: null });
    mockAdminGetUserById.mockResolvedValueOnce({
      data: { user: { last_sign_in_at: '2026-07-01T10:00:00Z' } },
      error: null,
    });

    const result = await sendUserInvite(shadowProfileId);

    expect(result).toEqual({ success: true, delivery: 'password-link' });
    expect(mockResetPasswordForEmail).toHaveBeenCalledWith(
      'active.student@example.com',
      expect.objectContaining({ redirectTo: expect.stringContaining('/accept-invitation') })
    );
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
    expect(mockAdminUpdateUserById).not.toHaveBeenCalled();
  });

  it('reports a failed password link instead of claiming success', async () => {
    mockAdminProfileSingle.mockResolvedValueOnce({ data: claimedProfile, error: null });
    mockAdminGetUserById.mockResolvedValueOnce({
      data: { user: { last_sign_in_at: '2026-07-01T10:00:00Z' } },
      error: null,
    });
    mockResetPasswordForEmail.mockResolvedValueOnce({ error: { message: 'smtp down' } });

    await expect(sendUserInvite(shadowProfileId)).rejects.toThrow('smtp down');
  });

  it('passes the auth user id — not the profile id — to the auth admin API', async () => {
    const authUserId = 'auth-user-id-distinct-from-profile-id';
    mockAdminProfileSingle.mockResolvedValueOnce({
      data: {
        email: 'invited.student@example.com',
        is_shadow: false,
        invite_email: null,
        user_id: authUserId,
        full_name: 'Invited Not Yet Signed In',
      },
      error: null,
    });

    await sendUserInvite(shadowProfileId);

    // Regression guard: these took `userId` (a profiles.id) before, which is a
    // different id space post-rebuild and silently addressed the wrong user.
    expect(mockAdminGetUserById).toHaveBeenCalledWith(authUserId);
    // An unconfirmed address gets the invite again.
    expect(mockAdminInviteUserByEmail).toHaveBeenCalledWith(
      'invited.student@example.com',
      expect.anything()
    );
    // Only what the mail is filled in from; no password, no address.
    expect(mockAdminUpdateUserById).toHaveBeenCalledTimes(1);
    expect(mockAdminUpdateUserById).toHaveBeenCalledWith(authUserId, {
      user_metadata: { password_pending: true },
    });
  });

  it('inviteShadowUser persists invite_email through the scoped RPC, then sends through the admin-read path', async () => {
    mockAdminProfileSingle.mockResolvedValueOnce({
      data: {
        email: 'placeholder@shadow.internal',
        is_shadow: true,
        invite_email: 'real.student@example.com',
        user_id: null,
        full_name: 'QA Test Invitee',
      },
      error: null,
    });

    const result = await inviteShadowUser(shadowProfileId, 'real.student@example.com');

    expect(result.success).toBe(true);
    // A plain UPDATE matched 0 rows for a teacher (RLS) and reported nothing (#3730).
    expect(mockRpc).toHaveBeenCalledWith('teacher_set_shadow_invite_email', {
      p_student_id: shadowProfileId,
      p_email: 'real.student@example.com',
    });
    expect(mockRlsUpdate).not.toHaveBeenCalled();
    expect(mockAdminInviteUserByEmail).toHaveBeenCalledWith(
      'real.student@example.com',
      expect.anything()
    );
  });

  it('surfaces a clear error when persisting invite_email fails, without attempting to send', async () => {
    mockRpc.mockResolvedValueOnce({ data: null, error: { message: 'permission denied' } });

    await expect(inviteShadowUser(shadowProfileId, 'real.student@example.com')).rejects.toThrow(
      'Could not save the invite email'
    );
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('says so when the profile is no longer an unclaimed student', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'teacher_set_shadow_invite_email: not an unclaimed student' },
    });

    await expect(inviteShadowUser(shadowProfileId, 'real.student@example.com')).rejects.toThrow(
      'Only unclaimed (shadow) profiles can be changed here'
    );
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  // GoTrue refuses an address that has an account. The card used to be saved
  // with it first, and then nobody could claim the card.
  it('refuses an address another profile holds, before anything is saved or sent', async () => {
    mockFindProfileByEmail.mockResolvedValueOnce({ id: 'somebody-else' });

    await expect(inviteShadowUser(shadowProfileId, ' Taken@Example.com ')).resolves.toEqual({
      success: false,
      error: 'addressTaken',
    });
    expect(mockFindProfileByEmail).toHaveBeenCalledWith(expect.anything(), 'taken@example.com');
    expect(mockRpc).not.toHaveBeenCalledWith('teacher_set_shadow_invite_email', expect.anything());
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('says the same when somebody takes the address between the check and the save', async () => {
    mockRpc.mockResolvedValueOnce({
      data: null,
      error: { code: '23505', message: 'duplicate key value violates "uq_profiles_invite_email"' },
    });

    await expect(inviteShadowUser(shadowProfileId, 'taken@example.com')).resolves.toEqual({
      success: false,
      error: 'addressTaken',
    });
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('rejects students from sending invites', async () => {
    mockSingle.mockResolvedValue({ data: { is_admin: false, is_teacher: false } });

    await expect(sendUserInvite(shadowProfileId)).rejects.toThrow(
      'Unauthorized: Only admins and teachers can send invites'
    );
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });
});

describe('sendUserInvite / inviteShadowUser - only the teacher’s own students', () => {
  const shadowRow = {
    email: 'placeholder@shadow.internal',
    is_shadow: true,
    invite_email: 'real.student@example.com',
    user_id: null,
    full_name: 'Student',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetUser.mockResolvedValue({ data: { user: { id: 'teacher-auth' } } });
    mockSingle.mockResolvedValue({
      data: { id: 'teacher-profile', is_admin: false, is_teacher: true },
    });
    mockAdminInviteUserByEmail.mockResolvedValue({ data: {}, error: null });
  });

  it("refuses a teacher inviting another teacher's student, before any admin read", async () => {
    mockCanActOnStudent.mockResolvedValue(false);

    await expect(sendUserInvite('0b1e7a11-2222-4222-8222-000000000002')).rejects.toThrow(
      'You can only invite your own students'
    );
    expect(mockCanActOnStudent).toHaveBeenCalledWith(
      expect.anything(),
      { profileId: 'teacher-profile', isAdmin: false },
      '0b1e7a11-2222-4222-8222-000000000002'
    );
    expect(mockAdminSelect).not.toHaveBeenCalled();
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it("refuses inviteShadowUser for another teacher's student without writing invite_email", async () => {
    mockCanActOnStudent.mockResolvedValue(false);

    await expect(
      inviteShadowUser('0b1e7a11-2222-4222-8222-000000000002', 'x@example.com')
    ).rejects.toThrow('You can only invite your own students');
    expect(mockRpc).not.toHaveBeenCalledWith('teacher_set_shadow_invite_email', expect.anything());
    expect(mockAdminInviteUserByEmail).not.toHaveBeenCalled();
  });

  it('lets a teacher invite their own student', async () => {
    mockAdminProfileSingle.mockResolvedValueOnce({ data: shadowRow, error: null });

    await expect(sendUserInvite('0b1e7a11-3333-4333-8333-000000000003')).resolves.toEqual(
      expect.objectContaining({ success: true })
    );
    expect(mockAdminInviteUserByEmail).toHaveBeenCalledWith(
      'real.student@example.com',
      expect.anything()
    );
  });

  it('lets an admin invite anyone, without asking the relation', async () => {
    mockSingle.mockResolvedValue({
      data: { id: 'admin-profile', is_admin: true, is_teacher: false },
    });
    mockCanActOnStudent.mockResolvedValue(false);
    mockAdminProfileSingle.mockResolvedValueOnce({ data: shadowRow, error: null });

    await expect(sendUserInvite('0b1e7a11-4444-4444-8444-000000000004')).resolves.toEqual(
      expect.objectContaining({ success: true })
    );
    expect(mockCanActOnStudent).not.toHaveBeenCalled();
    expect(mockAdminInviteUserByEmail).toHaveBeenCalled();
  });
});
