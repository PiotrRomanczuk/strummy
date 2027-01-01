import { createShadowUser } from '@/app/dashboard/actions';
import { syncLessonsFromCalendar } from '@/app/dashboard/calendar-actions';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getGoogleOAuth2Client } from '@/lib/google';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';
import { google } from 'googleapis';

// Mock dependencies. The calendar sync's role and student checks run on the
// real database in app/dashboard/calendar-actions.rls.test.ts.
jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));
jest.mock('@/lib/services/profile-email-lookup', () => ({
  ...jest.requireActual('@/lib/services/profile-email-lookup'),
  findProfileByEmail: jest.fn(),
}));

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(),
}));

jest.mock('@/lib/supabase/admin', () => ({
  createAdminClient: jest.fn(),
}));

jest.mock('@/lib/google', () => ({
  getGoogleOAuth2Client: jest.fn(),
}));

jest.mock('googleapis', () => ({
  google: {
    calendar: jest.fn(),
  },
}));

describe('Shadow Users', () => {
  const mockSupabase = {
    auth: {
      getUser: jest.fn(),
    },
    from: jest.fn(),
  };

  const mockAdminSupabase = {
    from: jest.fn(),
    rpc: jest.fn().mockResolvedValue({ error: null }),
    auth: {
      admin: {
        createUser: jest.fn(),
        listUsers: jest.fn(),
        generateLink: jest.fn(),
        updateUserById: jest.fn(),
      },
    },
  };

  const mockCalendar = {
    events: {
      list: jest.fn(),
    },
  };

  const mockOAuth2Client = {
    setCredentials: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (createClient as jest.Mock).mockResolvedValue(mockSupabase);
    (createAdminClient as jest.Mock).mockReturnValue(mockAdminSupabase);
    (getGoogleOAuth2Client as jest.Mock).mockReturnValue(mockOAuth2Client);
    (google.calendar as unknown as jest.Mock).mockReturnValue(mockCalendar);
    // createShadowUser reads its caller through the action gate.
    jest.mocked(getUserWithRolesSSR).mockResolvedValue({
      user: { id: 'teacher-123' },
      profileId: 'teacher-profile',
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isParent: false,
      isDevelopment: false,
    } as Awaited<ReturnType<typeof getUserWithRolesSSR>>);
  });

  it('should create a shadow user if student does not exist', async () => {
    // Mock authenticated user (teacher)
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'teacher-123' } },
    });

    // Mock user_integrations lookup (needed for getAuthenticatedCalendarClient)
    const mockIntegrationSelect = jest.fn().mockReturnThis();
    const mockIntegrationEq = jest.fn().mockReturnThis();
    const mockIntegrationSingle = jest.fn().mockResolvedValue({
      data: { access_token: 'fake-token', refresh_token: 'fake-refresh' },
      error: null,
    });

    // Mock the caller's own profile lookup — createShadowUser/syncLessonsFromCalendar
    // authorize the caller (must be admin/teacher) via this exact query before
    // ever looking for the student (that lookup goes through the admin
    // client via listUsers/generateLink below, not this cookie-bound client).
    const mockProfileSelect = jest.fn().mockReturnThis();
    const mockProfileEq = jest.fn().mockReturnThis();
    const mockProfileSingle = jest.fn().mockResolvedValue({
      data: { id: 'teacher-profile', is_admin: false, is_teacher: true },
      error: null,
    });

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'user_integrations') {
        return {
          select: mockIntegrationSelect,
          eq: mockIntegrationEq,
          single: mockIntegrationSingle,
        };
      }
      if (table === 'profiles') {
        return {
          select: mockProfileSelect,
          eq: mockProfileEq,
          single: mockProfileSingle,
        };
      }
      return {
        select: jest.fn().mockReturnThis(),
      };
    });

    // A shadow profile is inserted (is_shadow, no user_id); no sign-in account
    // is created and no existing profile is upserted.
    const mockAdminInsert = jest.fn((_row: unknown) => Promise.resolve({ error: null }));
    const mockAdminUpsert = jest.fn();
    mockAdminSupabase.from.mockReturnValue({ insert: mockAdminInsert, upsert: mockAdminUpsert });

    const email = 'newstudent@example.com';

    // Act
    const result = await createShadowUser(email);

    // Assert: the id is made before the insert, so the one returned is the one inserted
    expect(mockAdminInsert).toHaveBeenCalledWith(
      expect.objectContaining({ email, is_student: true, is_shadow: true, user_id: null })
    );
    const insertedId = (mockAdminInsert.mock.calls[0][0] as { id: string }).id;
    expect(insertedId).toEqual(expect.stringMatching(/^[0-9a-f-]{36}$/i));
    expect(mockAdminUpsert).not.toHaveBeenCalled();
    expect(mockAdminSupabase.auth.admin.generateLink).not.toHaveBeenCalled();
    expect(mockAdminSupabase.auth.admin.createUser).not.toHaveBeenCalled();
    expect(mockAdminSupabase.rpc).toHaveBeenCalledWith('ensure_teacher_student_link', {
      p_teacher_id: 'teacher-profile',
      p_student_id: insertedId,
      p_source: 'created',
    });

    expect(result).toEqual({ success: true, userId: insertedId });
  });
});

describe('Shadow Users', () => {
  const mockSupabase = {
    auth: {
      getUser: jest.fn(),
    },
    from: jest.fn(),
  };

  const mockAdminSupabase = {
    from: jest.fn(),
    rpc: jest.fn().mockResolvedValue({ error: null }),
    auth: {
      admin: {
        createUser: jest.fn(),
        listUsers: jest.fn(),
        generateLink: jest.fn(),
        updateUserById: jest.fn(),
      },
    },
  };

  const mockCalendar = {
    events: {
      list: jest.fn(),
    },
  };

  const mockOAuth2Client = {
    setCredentials: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    (createClient as jest.Mock).mockResolvedValue(mockSupabase);
    (createAdminClient as jest.Mock).mockReturnValue(mockAdminSupabase);
    (getGoogleOAuth2Client as jest.Mock).mockReturnValue(mockOAuth2Client);
    (google.calendar as unknown as jest.Mock).mockReturnValue(mockCalendar);
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: 'teacher-123' },
      profileId: 'teacher-123',
      isAdmin: false,
      isTeacher: true,
    });
    // No profile holds the address, so the sync falls back to createShadowUser.
    (findProfileByEmail as jest.Mock).mockResolvedValue(null);
  });

  it('should create a shadow user if student does not exist', async () => {
    // Mock authenticated user (teacher)
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: 'teacher-123' } },
    });

    // Mock user_integrations lookup (needed for getAuthenticatedCalendarClient)
    const mockIntegrationSelect = jest.fn().mockReturnThis();
    const mockIntegrationEq = jest.fn().mockReturnThis();
    const mockIntegrationSingle = jest.fn().mockResolvedValue({
      data: { access_token: 'fake-token', refresh_token: 'fake-refresh' },
      error: null,
    });

    // createShadowUser authorizes the CALLER (must be admin/teacher) by
    // user_id on this cookie-bound client; the student lookup by address
    // (findProfileByEmail, mocked above) runs on the admin client.
    const mockProfileSelect = jest.fn().mockReturnThis();
    const mockProfileEq = jest.fn().mockReturnThis();
    const mockProfileSingle = jest.fn().mockResolvedValue({
      data: { id: 'teacher-profile', is_admin: false, is_teacher: true },
      error: null,
    });

    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'user_integrations') {
        return {
          select: mockIntegrationSelect,
          eq: mockIntegrationEq,
          single: mockIntegrationSingle,
        };
      }
      if (table === 'profiles') {
        return {
          select: mockProfileSelect,
          eq: mockProfileEq,
          single: mockProfileSingle,
        };
      }
      return {
        select: jest.fn().mockReturnThis(),
      };
    });

    // Mock calendar events
    mockCalendar.events.list.mockResolvedValue({
      data: {
        items: [
          {
            id: 'event-1',
            summary: 'Lesson with newstudent@example.com',
            // isGuitarLesson() only treats Calendly-booked events as
            // guitar lessons — gates on this marker in the description.
            description: 'Powered by Calendly.com',
            start: { dateTime: '2023-01-01T10:00:00Z' },
            attendees: [{ email: 'newstudent@example.com' }],
          },
        ],
      },
    });

    // Mock admin client for creating user/profile and lessons
    const mockAdminInsert = jest.fn((_row: unknown) => Promise.resolve({ error: null }));
    const mockAdminUpsert = jest.fn();
    const mockAdminSelect = jest.fn().mockReturnThis();
    const mockAdminEq = jest.fn().mockReturnThis();
    const mockAdminSingle = jest.fn().mockResolvedValue({ data: null }); // Lesson not found

    mockAdminSupabase.from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          insert: mockAdminInsert,
          upsert: mockAdminUpsert,
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          single: jest.fn().mockResolvedValue({ data: null }),
        };
      }
      if (table === 'lessons') {
        return {
          select: mockAdminSelect,
          eq: mockAdminEq,
          order: jest.fn().mockReturnThis(),
          limit: jest.fn().mockReturnThis(),
          single: mockAdminSingle,
          insert: jest.fn().mockResolvedValue({ error: null }),
        };
      }
      return {
        select: jest.fn().mockReturnThis(),
      };
    });

    const email = 'newstudent@example.com';

    // Act
    const result = await syncLessonsFromCalendar(email);

    // Assert: a shadow profile, no sign-in account, no existing profile upserted
    expect(mockAdminInsert).toHaveBeenCalledWith(
      expect.objectContaining({ email, is_student: true, is_shadow: true, user_id: null })
    );
    expect(mockAdminUpsert).not.toHaveBeenCalled();
    expect(mockAdminSupabase.auth.admin.generateLink).not.toHaveBeenCalled();
    expect(mockAdminSupabase.auth.admin.createUser).not.toHaveBeenCalled();

    expect(result).toEqual({ success: true, count: 1 });
  });
});
