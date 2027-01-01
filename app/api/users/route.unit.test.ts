/**
 * @jest-environment node
 */

import { GET, PATCH, POST } from './route';
import { NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { withApiAuth } from '@/lib/auth/withApiAuth';

// Mock dependencies
jest.mock('@/lib/supabase/server');
jest.mock('@/lib/supabase/admin');

type MockCaller = {
  user: { id: string; email?: string } | null;
  profileId?: string;
  isAdmin?: boolean;
  isTeacher?: boolean;
  isStudent?: boolean;
  isDevelopment?: boolean;
};
type GateOptions = { requiredRole?: string | string[]; blockDemo?: boolean };

// The caller `withApiAuth` resolves. The fake gate applies the options the
// route passes (role list, demo block) the way the real one does, so these
// tests see the same 401/403 split; the real gate has its own tests.
const mockCaller = jest.fn<Promise<MockCaller>, []>();
jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: jest.fn(
    async (
      request: Request,
      options: GateOptions,
      handler: (authed: unknown, request: Request) => Promise<Response>
    ) => {
      const caller = await mockCaller();
      const refuse = (error: string, status: number) => Response.json({ error }, { status });
      if (!caller?.user) return refuse('Unauthorized', 401);
      const roles = {
        isAdmin: Boolean(caller.isAdmin),
        isTeacher: Boolean(caller.isTeacher),
        isStudent: Boolean(caller.isStudent),
      };
      const required = [options.requiredRole ?? []].flat();
      const has = (role: string) =>
        roles[`is${role[0].toUpperCase()}${role.slice(1)}` as 'isAdmin'];
      if (options.requiredRole !== undefined && !required.some(has))
        return refuse('Forbidden', 403);
      if (options.blockDemo && caller.isDevelopment) return refuse('Demo account', 403);
      const flags = { isParent: false, isDevelopment: Boolean(caller.isDevelopment) };
      const authed = {
        user: caller.user,
        profileId: caller.profileId ?? caller.user.id,
        roles,
        flags,
      };
      return handler(authed, request);
    }
  ),
}));

describe('Users API - GET endpoint', () => {
  const mockAdminUser = {
    user: { id: 'admin-id', email: 'admin@example.com' },
    isAdmin: true,
    isTeacher: false,
    isStudent: false,
    isDevelopment: false,
  };

  const mockProfiles = [
    {
      id: 'user-1',
      email: 'user1@example.com',
      full_name: 'John Doe',
      is_admin: false,
      is_teacher: false,
      is_student: true,
      is_shadow: false,
      is_active: true,
      student_status: 'active',
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
    },
    {
      id: 'user-2',
      email: 'user2@example.com',
      full_name: 'Jane Smith',
      is_admin: false,
      is_teacher: true,
      is_student: false,
      is_shadow: false,
      is_active: true,
      student_status: null,
      created_at: '2024-01-02T00:00:00Z',
      updated_at: '2024-01-02T00:00:00Z',
    },
    {
      id: 'user-3',
      email: 'shadow@example.com',
      full_name: 'Shadow User',
      is_admin: false,
      is_teacher: false,
      is_student: true,
      is_shadow: true,
      is_active: true,
      student_status: 'active',
      created_at: '2024-01-03T00:00:00Z',
      updated_at: '2024-01-03T00:00:00Z',
    },
  ];

  beforeEach(() => {
    jest.clearAllMocks();

    // The caller the gate resolves: admin
    mockCaller.mockResolvedValue(mockAdminUser);
  });

  describe('Registration status from is_shadow', () => {
    it('should derive isRegistered from is_shadow without auth.users lookup', async () => {
      const mockSupabase = {
        from: jest.fn((table) => {
          if (table === 'profiles') {
            return {
              select: jest.fn(() => ({
                order: jest.fn(() => ({
                  range: jest.fn(() =>
                    Promise.resolve({
                      data: mockProfiles,
                      error: null,
                      count: mockProfiles.length,
                    })
                  ),
                })),
              })),
            };
          }
          return {
            select: jest.fn(() => ({
              eq: jest.fn(() => ({
                single: jest.fn(() => Promise.resolve({ data: null, error: null })),
              })),
            })),
          };
        }),
      };

      (createClient as jest.Mock).mockResolvedValue(mockSupabase);

      const req = new NextRequest('http://localhost:3000/api/users');
      const response = await GET(req);

      expect(response.status).toBe(200);
      const data = await response.json();

      expect(data.data).toHaveLength(3);

      // Non-shadow users → isRegistered: true
      const user1 = data.data.find((u: { id: string }) => u.id === 'user-1');
      const user2 = data.data.find((u: { id: string }) => u.id === 'user-2');
      const shadowUser = data.data.find((u: { id: string }) => u.id === 'user-3');

      expect(user1.isRegistered).toBe(true);
      expect(user2.isRegistered).toBe(true);
      expect(shadowUser.isRegistered).toBe(false);

      // No admin client calls should be made in GET
      expect(createAdminClient).not.toHaveBeenCalled();
    });

    it('should include studentStatus in response defaulting to active', async () => {
      const profilesWithStatus = [
        { ...mockProfiles[0], student_status: 'archived' },
        { ...mockProfiles[1], student_status: null },
        { ...mockProfiles[2], student_status: 'active' },
      ];

      const mockSupabase = {
        from: jest.fn(() => ({
          select: jest.fn(() => ({
            order: jest.fn(() => ({
              range: jest.fn(() =>
                Promise.resolve({
                  data: profilesWithStatus,
                  error: null,
                  count: profilesWithStatus.length,
                })
              ),
            })),
          })),
        })),
      };

      (createClient as jest.Mock).mockResolvedValue(mockSupabase);

      const req = new NextRequest('http://localhost:3000/api/users');
      const response = await GET(req);

      expect(response.status).toBe(200);
      const data = await response.json();

      const user1 = data.data.find((u: { id: string }) => u.id === 'user-1');
      const user2 = data.data.find((u: { id: string }) => u.id === 'user-2');
      const user3 = data.data.find((u: { id: string }) => u.id === 'user-3');

      expect(user1.studentStatus).toBe('archived');
      expect(user2.studentStatus).toBe('active'); // null defaults to 'active'
      expect(user3.studentStatus).toBe('active');
    });
  });

  describe('Teacher roster scoping (profile-id space)', () => {
    it('scopes the roster by the teacher PROFILE id, never the auth id', async () => {
      // Regression guard: this filtered lessons with `.eq('teacher_id', user.id)`.
      // lessons.teacher_id holds a profiles.id, and auth ids are a separate id
      // space post-S2, so the roster matched zero lessons and the People page
      // showed no students at all — for every teacher, regardless of data.
      const TEACHER_AUTH_ID = 'auth-teacher-id';
      const TEACHER_PROFILE_ID = 'profile-teacher-id';

      mockCaller.mockResolvedValue({
        user: { id: TEACHER_AUTH_ID, email: 'teacher@example.com' },
        profileId: TEACHER_PROFILE_ID,
        isAdmin: false,
        isTeacher: true,
        isStudent: false,
        isDevelopment: false,
      });

      const linkEq = jest.fn(() => Promise.resolve({ data: [] }));
      const mockSupabase = {
        from: jest.fn(() => ({
          select: jest.fn(() => ({ eq: linkEq })),
        })),
      };
      (createClient as jest.Mock).mockResolvedValue(mockSupabase);

      const req = new NextRequest('http://localhost:3000/api/users');
      await GET(req);

      expect(linkEq).toHaveBeenCalledWith('teacher_id', TEACHER_PROFILE_ID);
      expect(linkEq).not.toHaveBeenCalledWith('teacher_id', TEACHER_AUTH_ID);
      // Own students come from the explicit links (#1073), not from lessons.
      expect(mockSupabase.from).toHaveBeenCalledWith('teacher_students');
      expect(mockSupabase.from).not.toHaveBeenCalledWith('lessons');
    });
  });

  describe('Authorization', () => {
    it('should return 401 for unauthorized users', async () => {
      mockCaller.mockResolvedValue({
        user: null,
        isAdmin: false,
        isTeacher: false,
        isStudent: false,
        isDevelopment: false,
      });

      const req = new NextRequest('http://localhost:3000/api/users');
      const response = await GET(req);

      expect(response.status).toBe(401);
      const data = await response.json();
      expect(data.error).toBe('Unauthorized');
    });

    it('should allow students to see only their own profile', async () => {
      const studentUser = {
        user: { id: 'student-id', email: 'student@example.com' },
        isAdmin: false,
        isTeacher: false,
        isStudent: true,
        isDevelopment: false,
      };

      mockCaller.mockResolvedValue(studentUser);

      const mockSupabase = {
        from: jest.fn(() => ({
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: jest.fn(() =>
                Promise.resolve({
                  data: {
                    id: 'student-id',
                    email: 'student@example.com',
                    full_name: 'Student Name',
                    is_admin: false,
                    is_teacher: false,
                    is_student: true,
                    is_shadow: false,
                    is_active: true,
                    student_status: 'active',
                    created_at: '2024-01-01T00:00:00Z',
                    updated_at: '2024-01-01T00:00:00Z',
                  },
                  error: null,
                })
              ),
            })),
          })),
        })),
      };

      (createClient as jest.Mock).mockResolvedValue(mockSupabase);

      const req = new NextRequest('http://localhost:3000/api/users');
      const response = await GET(req);

      expect(response.status).toBe(200);
      const data = await response.json();

      expect(data.data).toHaveLength(1);
      expect(data.data[0].id).toBe('student-id');
    });
  });

  describe('Filtering and Pagination', () => {
    it('should support search query parameter', async () => {
      const mockSupabase = {
        from: jest.fn(() => ({
          select: jest.fn(() => ({
            or: jest.fn(() => ({
              order: jest.fn(() => ({
                range: jest.fn(() =>
                  Promise.resolve({
                    data: [mockProfiles[0]],
                    error: null,
                    count: 1,
                  })
                ),
              })),
            })),
          })),
        })),
      };

      (createClient as jest.Mock).mockResolvedValue(mockSupabase);

      const req = new NextRequest('http://localhost:3000/api/users?search=John');
      const response = await GET(req);

      expect(response.status).toBe(200);
      await response.json();

      expect(mockSupabase.from).toHaveBeenCalledWith('profiles');
    });

    it('should support pagination with limit and offset', async () => {
      const mockSupabase = {
        from: jest.fn(() => ({
          select: jest.fn(() => ({
            order: jest.fn(() => ({
              range: jest.fn((start: number, end: number) => {
                expect(start).toBe(10);
                expect(end).toBe(19);
                return Promise.resolve({
                  data: [],
                  error: null,
                  count: 0,
                });
              }),
            })),
          })),
        })),
      };

      (createClient as jest.Mock).mockResolvedValue(mockSupabase);

      const req = new NextRequest('http://localhost:3000/api/users?limit=10&offset=10');
      const response = await GET(req);

      expect(response.status).toBe(200);
    });

    // #3014: student_status is an enum. An unknown value used to go straight
    // into .eq() and come back from Postgres as a 500 (22P02).
    describe('studentStatus filter', () => {
      const rosterQuery = () => {
        const range = jest.fn(() => Promise.resolve({ data: [], error: null, count: 0 }));
        const order = jest.fn(() => ({ range }));
        const eq = jest.fn(() => ({ order }));
        const mockSupabase = { from: jest.fn(() => ({ select: jest.fn(() => ({ eq, order })) })) };
        (createClient as jest.Mock).mockResolvedValue(mockSupabase);
        return { mockSupabase, eq };
      };

      it('filters by a student_status enum value', async () => {
        const { eq } = rosterQuery();

        const response = await GET(
          new NextRequest('http://localhost:3000/api/users?studentStatus=archived')
        );

        expect(response.status).toBe(200);
        expect(eq).toHaveBeenCalledWith('student_status', 'archived');
      });

      it('treats "all" and an empty value as no filter', async () => {
        const { eq } = rosterQuery();

        for (const value of ['all', '']) {
          const response = await GET(
            new NextRequest(`http://localhost:3000/api/users?studentStatus=${value}`)
          );
          expect(response.status).toBe(200);
        }
        expect(eq).not.toHaveBeenCalled();
      });

      it('rejects a value outside the enum with 400 before querying', async () => {
        const { mockSupabase } = rosterQuery();

        const response = await GET(
          new NextRequest('http://localhost:3000/api/users?studentStatus=pending')
        );

        expect(response.status).toBe(400);
        expect(await response.json()).toEqual({ error: 'Invalid studentStatus' });
        expect(mockSupabase.from).not.toHaveBeenCalled();
      });
    });
  });
});

describe('Users API - POST endpoint', () => {
  const mockAdminUser = {
    user: { id: 'admin-id', email: 'admin@example.com' },
    isAdmin: true,
    isTeacher: false,
    isStudent: false,
    isDevelopment: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCaller.mockResolvedValue(mockAdminUser);
  });

  type Lookup = { data: { id: string }[] | null; error: unknown };
  const FREE: Lookup = { data: [], error: null };

  /** The two service-role lookups that ask whether a profile holds an address. */
  const mockAddressLookups = ({ byEmail = FREE, byInvite = FREE } = {}) => {
    const eq = jest.fn((_column: string, _value: string) => ({
      limit: () => Promise.resolve(byEmail),
    }));
    const ilike = jest.fn((_column: string, _pattern: string) => ({
      limit: () => Promise.resolve(byInvite),
    }));
    (createAdminClient as jest.Mock).mockReturnValue({
      from: () => ({ select: () => ({ eq, ilike }) }),
    });
    return { eq, ilike };
  };

  /**
   * The caller's client: an insert that returns nothing to `.select()` from (a
   * teacher cannot read the row yet), then the read of the new profile. The
   * invite address is free.
   */
  const mockShadowClient = (
    read: { data: unknown; error: unknown } = {
      data: { id: 'shadow-id', is_shadow: true },
      error: null,
    }
  ) => {
    mockAddressLookups();
    const insert = jest.fn((_rows: Record<string, unknown>[]) => Promise.resolve({ error: null }));
    (createClient as jest.Mock).mockResolvedValue({
      from: () => ({
        insert,
        select: () => ({ eq: () => ({ single: () => Promise.resolve(read) }) }),
      }),
    });
    return insert;
  };

  it('answers 201 with the new id when the created shadow cannot be read back', async () => {
    const insert = mockShadowClient({ data: null, error: { message: 'connection reset' } });

    const response = await POST(
      new Request('http://localhost:3000/api/users', {
        method: 'POST',
        body: JSON.stringify({ full_name: 'Emma', isStudent: true }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      id: insert.mock.calls[0][0][0].id,
      is_shadow: true,
    });
  });

  it('answers fixed text when the shadow insert fails, not the database message', async () => {
    const insert = mockShadowClient();
    insert.mockResolvedValueOnce({
      error: { code: '42501', message: 'new row violates row-level security policy' },
    } as never);

    const response = await POST(
      new Request('http://localhost:3000/api/users', {
        method: 'POST',
        body: JSON.stringify({ full_name: 'Emma', isStudent: true }),
      })
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Could not create the student' });
  });

  it('should create a shadow user when email is empty', async () => {
    mockShadowClient({
      data: {
        id: 'new-shadow-id',
        email: 'shadow_new-shadow-id@placeholder.com',
        full_name: 'Shadow Student',
        is_shadow: true,
        is_student: true,
      },
      error: null,
    });

    const bodyData = JSON.stringify({
      firstName: 'Shadow',
      lastName: 'Student',
      isStudent: true,
    });

    // Create a proper Request object with text() method
    const req = {
      url: 'http://localhost:3000/api/users',
      method: 'POST',
      text: jest.fn().mockResolvedValue(bodyData),
    } as unknown as Request;

    const response = await POST(req);

    expect(response.status).toBe(201);
    const data = await response.json();
    expect(data.is_shadow).toBe(true);
  });

  it('keeps the address of a student added with an e-mail, and sends nothing yet', async () => {
    const insert = mockShadowClient();
    const req = {
      url: 'http://localhost:3000/api/users',
      method: 'POST',
      text: jest.fn().mockResolvedValue(
        JSON.stringify({
          email: '',
          full_name: 'Emma',
          isStudent: true,
          inviteEmail: 'emma@example.com',
        })
      ),
    } as unknown as Request;

    expect((await POST(req)).status).toBe(201);
    expect(insert).toHaveBeenCalledWith([
      expect.objectContaining({ invite_email: 'emma@example.com', is_shadow: true }),
    ]);
  });

  describe('a student added with an address a profile already has', () => {
    const TAKEN: Lookup = { data: [{ id: 'someone' }], error: null };
    const addStudent = async (inviteEmail: string) => {
      const response = await POST(
        new Request('http://localhost:3000/api/users', {
          method: 'POST',
          body: JSON.stringify({ email: '', full_name: 'Emma', isStudent: true, inviteEmail }),
        })
      );
      return { status: response.status, body: await response.json() };
    };
    const refused = {
      status: 409,
      body: { error: 'A profile with this address already exists' },
    };

    it.each([
      ['its own e-mail', { byEmail: TAKEN }],
      ['the address it is invited under', { byInvite: TAKEN }],
    ])('is refused before a second card is made: held as %s', async (_how, held) => {
      const insert = mockShadowClient();
      mockAddressLookups(held);

      expect(await addStudent('emma@example.com')).toEqual(refused);
      expect(insert).not.toHaveBeenCalled();
    });

    it('is looked up the way addresses are stored: trimmed, lower-case, _ taken literally', async () => {
      mockShadowClient();
      const { eq, ilike } = mockAddressLookups();

      expect((await addStudent('  Emma_Lee@Example.COM ')).status).toBe(201);
      expect(eq).toHaveBeenCalledWith('email', 'emma_lee@example.com');
      expect(ilike).toHaveBeenCalledWith('invite_email', 'emma\\_lee@example.com');
    });

    it('is refused too when the same form arrives twice at once (unique address)', async () => {
      const insert = mockShadowClient();
      insert.mockResolvedValueOnce({
        error: {
          code: '23505',
          message: 'duplicate key value violates "uq_profiles_invite_email"',
        },
      } as never);

      expect(await addStudent('emma@example.com')).toEqual(refused);
    });

    it('is not guessed free when the lookup fails (500, nothing written)', async () => {
      const insert = mockShadowClient();
      mockAddressLookups({ byInvite: { data: null, error: { message: 'connection reset' } } });

      expect(await addStudent('emma@example.com')).toEqual({
        status: 500,
        body: { error: 'Internal server error' },
      });
      expect(insert).not.toHaveBeenCalled();
    });

    it('is not looked up when the student has no address', async () => {
      mockShadowClient();
      const { eq, ilike } = mockAddressLookups({ byEmail: TAKEN, byInvite: TAKEN });

      expect((await addStudent('')).status).toBe(201);
      expect(eq).not.toHaveBeenCalled();
      expect(ilike).not.toHaveBeenCalled();
    });
  });

  it('should persist student intake fields on the shadow profile', async () => {
    const insertMock = mockShadowClient();

    const bodyData = JSON.stringify({
      email: '',
      full_name: 'Emma Johnson',
      isStudent: true,
      isShadow: true,
      inviteEmail: 'emma@example.com',
      skillLevel: 'advanced',
      instrument: 'Guitar',
      startDate: '2026-04-23',
      avatarColor: '#c89523',
      parentName: 'Karen',
      parentEmail: 'karen@example.com',
      lessonDayOfWeek: 4,
      lessonTimeLocal: '16:00',
      lessonDurationMinutes: 45,
      lessonRate: 65,
      billingCycle: 'monthly',
      goals: 'Wants to play at a wedding',
    });

    const req = {
      url: 'http://localhost:3000/api/users',
      method: 'POST',
      text: jest.fn().mockResolvedValue(bodyData),
    } as unknown as Request;

    const response = await POST(req);
    expect(response.status).toBe(201);

    const insertedRows = insertMock.mock.calls[0][0];
    expect(insertedRows[0]).toMatchObject({
      full_name: 'Emma Johnson',
      invite_email: 'emma@example.com',
      is_shadow: true,
      skill_level: 'advanced',
      instrument: 'Guitar',
      start_date: '2026-04-23',
      avatar_color: '#c89523',
      parent_name: 'Karen',
      parent_email: 'karen@example.com',
      lesson_day_of_week: 4,
      lesson_time_local: '16:00',
      lesson_duration_minutes: 45,
      lesson_rate: 65,
      billing_cycle: 'monthly',
      notes: 'Wants to play at a wedding',
    });
  });

  it('should return 401 for unauthorized users', async () => {
    mockCaller.mockResolvedValue({
      user: null,
      isAdmin: false,
      isTeacher: false,
      isStudent: false,
      isDevelopment: false,
    });

    const bodyData = JSON.stringify({
      email: 'test@example.com',
      firstName: 'Test',
      lastName: 'User',
    });

    const req = {
      url: 'http://localhost:3000/api/users',
      method: 'POST',
      text: jest.fn().mockResolvedValue(bodyData),
    } as unknown as Request;

    const response = await POST(req);

    expect(response.status).toBe(401);
  });

  it.each([{ lessonRate: 120 }, { lessonRate: null }, { billingCycle: 'weekly' }])(
    'refuses a teacher who sends %p (403): only an admin sets the rate',
    async (field) => {
      mockCaller.mockResolvedValue({
        user: { id: 'teacher-id', email: 'teacher@example.com' },
        isAdmin: false,
        isTeacher: true,
        isStudent: false,
        isDevelopment: false,
      });
      const response = await POST({
        url: 'http://localhost:3000/api/users',
        method: 'POST',
        text: jest.fn().mockResolvedValue(JSON.stringify({ full_name: 'New Student', ...field })),
      } as unknown as Request);

      expect(response.status).toBe(403);
      expect(createClient).not.toHaveBeenCalled();
    }
  );

  it('should return 403 when teacher tries to create admin or teacher', async () => {
    mockCaller.mockResolvedValue({
      user: { id: 'teacher-id', email: 'teacher@example.com' },
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isDevelopment: false,
    });

    const bodyData = JSON.stringify({
      email: 'newadmin@example.com',
      firstName: 'New',
      lastName: 'Admin',
      isAdmin: true,
    });

    const req = {
      url: 'http://localhost:3000/api/users',
      method: 'POST',
      text: jest.fn().mockResolvedValue(bodyData),
    } as unknown as Request;

    const response = await POST(req);

    expect(response.status).toBe(403);
    const data = await response.json();
    expect(data.error).toBe('Teachers can only create students');
  });

  describe('an account with an address', () => {
    const free = { data: [], error: null };
    const failed = { data: null, error: { message: 'connection reset' } };

    /** Both address lookups, the account and the profile found for it. */
    const mockAccountPath = ({ byEmail = free, byInvite = free }: Record<string, unknown> = {}) => {
      const spies = {
        createAccount: jest.fn(() =>
          Promise.resolve({ data: { user: { id: 'student-auth' } }, error: null })
        ),
        rpc: jest.fn(() => Promise.resolve({ error: null })),
        update: jest.fn(() => ({
          eq: () => ({ select: () => ({ single: () => Promise.resolve({ data: {} }) }) }),
        })),
      };
      const profile = { id: 'student-profile-id', created_at: 'earlier', updated_at: 'now' };
      const from = () => ({
        select: () => ({
          eq: () => ({
            limit: () => Promise.resolve(byEmail),
            single: () => Promise.resolve({ data: profile, error: null }),
          }),
          ilike: () => ({ limit: () => Promise.resolve(byInvite) }),
        }),
        update: spies.update,
      });
      (createClient as jest.Mock).mockResolvedValue({
        from: () => ({
          select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: null }) }) }),
        }),
      });
      (createAdminClient as jest.Mock).mockReturnValue({
        auth: { admin: { createUser: spies.createAccount } },
        rpc: spies.rpc,
        from,
      });
      return spies;
    };
    const postAddress = () =>
      POST(
        new Request('http://localhost:3000/api/users', {
          method: 'POST',
          body: JSON.stringify({ email: 'new@example.com', isStudent: true }),
        })
      );

    it.each([
      ['email', { byEmail: failed }],
      ['invite_email', { byInvite: failed }],
    ])('is not created when the %s lookup fails (500)', async (_column, lookups) => {
      const { createAccount } = mockAccountPath(lookups);

      const response = await postAddress();

      expect(response.status).toBe(500);
      expect(await response.json()).toEqual({ error: 'Internal server error' });
      expect(createAccount).not.toHaveBeenCalled();
    });

    it('neither links nor updates a profile that existed before the request (409)', async () => {
      // Admin and teacher: the caller for whom the route would create a link.
      mockCaller.mockResolvedValue({ ...mockAdminUser, isTeacher: true });
      const { createAccount, rpc, update } = mockAccountPath();

      const response = await postAddress();

      expect(response.status).toBe(409);
      expect(createAccount).toHaveBeenCalledTimes(1);
      expect(rpc).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
    });
  });

  it('links a student created with an e-mail to the creating admin-teacher (#1073)', async () => {
    mockCaller.mockResolvedValue({
      user: { id: 'teacher-auth-id', email: 'teacher@example.com' },
      profileId: 'teacher-profile-id',
      isAdmin: true, // a teacher without this role cannot create an account
      isTeacher: true,
      isStudent: false,
      isDevelopment: false,
    });
    (createClient as jest.Mock).mockResolvedValue({});

    const rpc = jest.fn(() => Promise.resolve({ error: null }));
    const created = { id: 'student-profile-id', is_student: true };
    (createAdminClient as jest.Mock).mockReturnValue({
      rpc,
      auth: {
        admin: {
          createUser: () =>
            Promise.resolve({ data: { user: { id: 'student-auth' } }, error: null }),
        },
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            limit: () => Promise.resolve({ data: [], error: null }),
            single: () =>
              Promise.resolve({
                data: { id: created.id, created_at: 'minted', updated_at: 'minted' },
                error: null,
              }),
          }),
          ilike: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }),
        }),
        update: () => ({
          eq: () => ({ select: () => ({ single: () => Promise.resolve({ data: created }) }) }),
        }),
      }),
    });

    const req = {
      url: 'http://localhost:3000/api/users',
      method: 'POST',
      text: jest
        .fn()
        .mockResolvedValue(
          JSON.stringify({ email: 'new@example.com', firstName: 'New', isStudent: true })
        ),
    } as unknown as Request;

    const response = await POST(req);

    expect(response.status).toBe(201);
    expect(rpc).toHaveBeenCalledWith('ensure_teacher_student_link', {
      p_teacher_id: 'teacher-profile-id',
      p_student_id: 'student-profile-id',
      p_source: 'created',
    });
  });
  it('returns linkError when the new student cannot be linked to the teacher', async () => {
    mockCaller.mockResolvedValue({
      user: { id: 'teacher-auth-id', email: 'teacher@example.com' },
      profileId: 'teacher-profile-id',
      isAdmin: true, // a teacher without this role cannot create an account
      isTeacher: true,
      isStudent: false,
      isDevelopment: false,
    });
    (createClient as jest.Mock).mockResolvedValue({});

    const rpc = jest.fn(() => Promise.resolve({ error: { message: 'link failed' } }));
    const created = { id: 'student-profile-id', is_student: true };
    (createAdminClient as jest.Mock).mockReturnValue({
      rpc,
      auth: {
        admin: {
          createUser: () =>
            Promise.resolve({ data: { user: { id: 'student-auth' } }, error: null }),
        },
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            limit: () => Promise.resolve({ data: [], error: null }),
            single: () =>
              Promise.resolve({
                data: { id: created.id, created_at: 'minted', updated_at: 'minted' },
                error: null,
              }),
          }),
          ilike: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }),
        }),
        update: () => ({
          eq: () => ({ select: () => ({ single: () => Promise.resolve({ data: created }) }) }),
        }),
      }),
    });

    const req = {
      url: 'http://localhost:3000/api/users',
      method: 'POST',
      text: jest
        .fn()
        .mockResolvedValue(
          JSON.stringify({ email: 'new@example.com', firstName: 'New', isStudent: true })
        ),
    } as unknown as Request;

    const response = await POST(req);

    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body.linkError).toMatch(/not linked/);
  });
});

describe('Users API - PATCH: an admin sets a free invite address', () => {
  const SHADOW_ID = '11111111-1111-4111-8111-111111111111';
  const rows = (...ids: string[]) => ({ data: ids.map((id) => ({ id })), error: null });
  type Result = { data?: unknown; error: unknown };
  type Mocks = { byEmail?: Result; byInvite?: Result; read?: Result; saved?: Result };

  /** The caller's client finds the shadow; only the admin client sees who holds the address. */
  const mockClients = ({ byEmail = rows(), byInvite = rows(), read, saved }: Mocks = {}) => {
    const update = jest.fn(() => ({
      eq: () => ({
        select: () => ({
          single: () => Promise.resolve(saved ?? { data: { id: SHADOW_ID }, error: null }),
        }),
      }),
    }));
    const sendInvite = jest.fn((_email: string, _options: unknown) =>
      Promise.resolve({ data: { user: null }, error: null as unknown })
    );
    (createClient as jest.Mock).mockResolvedValue({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: () =>
              Promise.resolve(read ?? { data: { id: SHADOW_ID, is_shadow: true }, error: null }),
          }),
        }),
        update,
      }),
    });
    (createAdminClient as jest.Mock).mockReturnValue({
      auth: { admin: { inviteUserByEmail: sendInvite } },
      from: () => ({
        select: () => ({
          eq: () => ({
            limit: () => Promise.resolve(byEmail),
            single: () => Promise.resolve({ data: null, error: null }),
            maybeSingle: () => Promise.resolve({ data: null, error: null }),
          }),
          ilike: () => ({ limit: () => Promise.resolve(byInvite) }),
        }),
      }),
    });
    return { update, sendInvite };
  };
  const patch = async () => {
    const response = await PATCH(
      new Request('http://localhost:3000/api/users', {
        method: 'PATCH',
        body: JSON.stringify({ userId: SHADOW_ID, inviteEmail: 'taken@example.com' }),
      })
    );
    return { status: response.status, body: (await response.json()) as { error?: string } };
  };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCaller.mockResolvedValue({ user: { id: 'admin-auth-id' }, isAdmin: true });
  });

  it.each([
    ['e-mail', { byEmail: rows('someone-else') }],
    ['invite address', { byInvite: rows('someone-else') }],
    ['invite address beside this shadow', { byInvite: rows(SHADOW_ID, 'someone-else') }],
  ])('refuses an address another profile holds as its %s (409)', async (_column, held) => {
    const { update, sendInvite } = mockClients(held);

    expect(await patch()).toEqual({
      status: 409,
      body: { error: 'A profile with this address already exists' },
    });
    expect(update).not.toHaveBeenCalled();
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('accepts the address this shadow already waits for', async () => {
    const { update, sendInvite } = mockClients({ byInvite: rows(SHADOW_ID) });

    expect((await patch()).status).toBe(200);
    expect(update).toHaveBeenCalledWith({ invite_email: 'taken@example.com' });
    expect(sendInvite).toHaveBeenCalledTimes(1);
  });

  it('leads the invite to the page that sets the password, at the run-time address', async () => {
    const before = process.env.APP_URL;
    process.env.APP_URL = 'https://app.example.com/';
    try {
      const { sendInvite } = mockClients();
      expect((await patch()).status).toBe(200);
      expect(sendInvite).toHaveBeenCalledWith(
        'taken@example.com',
        expect.objectContaining({ redirectTo: 'https://app.example.com/accept-invitation' })
      );
    } finally {
      if (before === undefined) delete process.env.APP_URL;
      else process.env.APP_URL = before;
    }
  });

  it('refuses a teacher before any service-role lookup (403)', async () => {
    mockCaller.mockResolvedValue({ user: { id: 'teacher-auth-id' }, isTeacher: true });
    mockClients({ byEmail: rows('someone-else') });

    expect((await patch()).status).toBe(403);
    expect(createClient).not.toHaveBeenCalled();
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it.each([
    ['the profile read fails', { read: { data: null, error: { message: 'db: relation x' } } }, 500],
    ['the update fails', { saved: { data: null, error: { message: 'db: relation x' } } }, 500],
  ])('answers fixed text when %s', async (_case, failure, status) => {
    mockClients(failure);

    expect(await patch()).toEqual({ status, body: { error: 'Internal server error' } });
  });

  it('answers 404 for a profile the caller cannot find', async () => {
    const { update } = mockClients({ read: { data: null, error: null } });

    expect(await patch()).toEqual({ status: 404, body: { error: 'Profile not found' } });
    expect(update).not.toHaveBeenCalled();
  });

  it('answers fixed text when the invite cannot be sent, without the mail error', async () => {
    const { sendInvite } = mockClients();
    sendInvite.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'smtp down at mail.internal' },
    });

    expect(await patch()).toEqual({
      status: 502,
      body: { error: 'Invite email saved but sending failed' },
    });
  });
});

describe('Users API - the gate each method goes through', () => {
  const request = (method: string) =>
    new Request('http://localhost:3000/api/users', {
      method,
      body: method === 'GET' ? undefined : JSON.stringify({}),
    });
  const gateOptionsOf = () => (withApiAuth as jest.Mock).mock.calls[0][1];

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET admits every signed-in role and leaves demo accounts readable', async () => {
    mockCaller.mockResolvedValue({ user: null });
    await GET(request('GET'));
    expect(gateOptionsOf()).toEqual({ requiredRole: ['admin', 'teacher', 'student'] });
  });

  it('POST needs admin or teacher and refuses demo accounts', async () => {
    mockCaller.mockResolvedValue({ user: null });
    await POST(request('POST'));
    expect(gateOptionsOf()).toEqual({ requiredRole: ['admin', 'teacher'], blockDemo: true });
  });

  it('PATCH needs admin and refuses demo accounts', async () => {
    mockCaller.mockResolvedValue({ user: null });
    await PATCH(request('PATCH'));
    expect(gateOptionsOf()).toEqual({ requiredRole: ['admin'], blockDemo: true });
  });

  it('answers 403, not 401, to a signed-in caller without a role', async () => {
    mockCaller.mockResolvedValue({ user: { id: 'no-role' } });
    const response = await GET(request('GET'));
    expect(response.status).toBe(403);
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each([
    ['POST', POST],
    ['PATCH', PATCH],
  ])('a student cannot %s (403, nothing written)', async (method, handler) => {
    mockCaller.mockResolvedValue({ user: { id: 'student-id' }, isStudent: true });
    const response = await handler(request(method));
    expect(response.status).toBe(403);
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it('a demo teacher cannot create a user', async () => {
    mockCaller.mockResolvedValue({ user: { id: 't' }, isTeacher: true, isDevelopment: true });
    const response = await POST(request('POST'));
    expect(response.status).toBe(403);
    expect(createAdminClient).not.toHaveBeenCalled();
  });
});

describe('Users API - input validation', () => {
  const admin = { user: { id: 'admin-id' }, isAdmin: true, isDevelopment: false };

  beforeEach(() => {
    jest.clearAllMocks();
    mockCaller.mockResolvedValue(admin);
  });

  /** A list query that records `.or()` and `.range()` and answers an empty page. */
  function mockListClient() {
    const calls = { or: [] as string[], range: [] as number[][] };
    const builder: Record<string, unknown> = {};
    for (const name of ['select', 'order', 'eq', 'in']) builder[name] = jest.fn(() => builder);
    builder.or = jest.fn((filter: string) => {
      calls.or.push(filter);
      return builder;
    });
    builder.range = jest.fn((from: number, to: number) => {
      calls.range.push([from, to]);
      return Promise.resolve({ data: [], error: null, count: 0 });
    });
    (createClient as jest.Mock).mockResolvedValue({ from: jest.fn(() => builder) });
    return calls;
  }

  const list = (query: string) => GET(new NextRequest(`http://localhost:3000/api/users${query}`));

  it.each([
    'limit=0',
    'limit=-1',
    'limit=abc',
    'limit=NaN',
    'limit=1.5',
    'limit=201',
    'limit=99999999999',
    'offset=-1',
    'offset=abc',
    'offset=1000001',
  ])('answers 400 to ?%s and does not query', async (query) => {
    const calls = mockListClient();
    const response = await list(`?${query}`);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Invalid limit or offset' });
    expect(calls.range).toEqual([]);
  });

  it('defaults to 50 rows from 0 and accepts the upper bounds', async () => {
    const calls = mockListClient();
    expect((await list('')).status).toBe(200);
    expect((await list('?limit=200&offset=1000000')).status).toBe(200);
    expect((await list('?limit=&offset=')).status).toBe(200);
    expect(calls.range).toEqual([
      [0, 49],
      [1000000, 1000199],
      [0, 49],
    ]);
  });

  it.each(['%', '_', '*', ',', '(', ')', '\\', '"', "'", 'a,id.gt.0', 'x%,is_admin.eq.true', '")'])(
    'keeps search %p from adding syntax to the filter',
    async (term) => {
      const calls = mockListClient();
      expect((await list(`?search=${encodeURIComponent(term)}`)).status).toBe(200);
      // The only syntax in the filter is the two conditions the route writes itself: what was
      // typed stays inside each pair of quotes, with every `"` and `\` in it escaped.
      expect(calls.or[0]).toMatch(
        /^email\.imatch\."(?:[^"\\]|\\["\\])*",full_name\.imatch\."(?:[^"\\]|\\["\\])*"$/
      );
    }
  );

  it('answers 500 with fixed text when the list query fails', async () => {
    const builder: Record<string, unknown> = {};
    for (const name of ['select', 'order', 'or', 'eq', 'in']) builder[name] = () => builder;
    builder.range = () =>
      Promise.resolve({ data: null, error: { code: 'XX000', message: 'relation secret_z' } });
    (createClient as jest.Mock).mockResolvedValue({ from: () => builder });
    const response = await list('');
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Internal server error' });
  });

  const post = (body: Record<string, unknown>) =>
    POST(
      new Request('http://localhost:3000/api/users', { method: 'POST', body: JSON.stringify(body) })
    );

  it.each([
    ['month 13', '2026-13-01'],
    ['30 February', '2026-02-30'],
    ['year 1800', '1800-01-01'],
  ])('answers 400 to a start date with %s', async (_label, startDate) => {
    expect((await post({ full_name: 'Emma', startDate })).status).toBe(400);
  });

  it.each([
    ['a malformed e-mail', { email: 'not-an-address' }],
    ['a malformed invite address', { inviteEmail: 'not-an-address' }],
    ['a 256-character name', { full_name: 'a'.repeat(256) }],
    ['a 51-character phone', { phone: '1'.repeat(51) }],
    ['5001 characters of notes', { notes: 'a'.repeat(5001) }],
    ['a role that is not a boolean', { isStudent: 'yes' }],
  ])('POST answers 400 to %s and creates nothing', async (_label, field) => {
    const from = jest.fn();
    const createUser = jest.fn();
    (createClient as jest.Mock).mockResolvedValue({ from });
    (createAdminClient as jest.Mock).mockReturnValue({ from, auth: { admin: { createUser } } });

    expect((await post({ full_name: 'Emma', ...field })).status).toBe(400);
    expect(from).not.toHaveBeenCalled();
    expect(createUser).not.toHaveBeenCalled();
  });

  it('keeps isStudent: false from making a shadow profile a non-student', async () => {
    const insert = jest.fn((_rows: Record<string, unknown>[]) => Promise.resolve({ error: null }));
    (createClient as jest.Mock).mockResolvedValue({
      from: () => ({
        insert,
        select: () => ({
          eq: () => ({ single: () => Promise.resolve({ data: { id: 's' }, error: null }) }),
        }),
      }),
    });
    expect((await post({ full_name: 'Emma', isStudent: false })).status).toBe(201);
    expect(insert.mock.calls[0][0][0]).toMatchObject({ is_student: true, is_shadow: true });
  });

  it('answers fixed text when the auth server refuses to create the account', async () => {
    mockCaller.mockResolvedValue({ ...admin, isTeacher: false });
    (createClient as jest.Mock).mockResolvedValue({});
    (createAdminClient as jest.Mock).mockReturnValue({
      auth: {
        admin: {
          createUser: () =>
            Promise.resolve({ data: { user: null }, error: { message: 'gotrue secret_q' } }),
        },
      },
      from: () => ({
        select: () => ({
          eq: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }),
          ilike: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }),
        }),
      }),
    });
    const response = await post({ email: 'new@example.com', firstName: 'New' });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'Could not create the account' });
  });
});
