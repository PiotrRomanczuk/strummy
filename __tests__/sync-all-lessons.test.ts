import { syncAllLessonsFromCalendar } from '@/app/dashboard/calendar-actions';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getGoogleOAuth2Client } from '@/lib/google';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';
import { google } from 'googleapis';

// Mock dependencies. The sync's role and student checks run on the real
// database in app/dashboard/calendar-actions.rls.test.ts.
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

// Mock createShadowUser and syncSingleEvent (which are internal to actions.ts but we can mock the DB calls they make)
// Actually, since syncAllLessonsFromCalendar calls createShadowUser which is exported, we might want to mock it if we could.
// But since they are in the same file, jest.mock on the file itself won't work for internal calls easily without some rewiring.
// Instead, we will mock the underlying Supabase calls that createShadowUser makes.

describe('Sync All Lessons', () => {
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
  });

  it('should sync lessons for all students found in calendar events', async () => {
    // 1. Mock Auth User (Teacher)
    const teacherId = 'teacher-123';
    const teacherEmail = 'teacher@example.com';
    mockSupabase.auth.getUser.mockResolvedValue({
      data: { user: { id: teacherId, email: teacherEmail } },
    });
    (getUserWithRolesSSR as jest.Mock).mockResolvedValue({
      user: { id: teacherId, email: teacherEmail },
      profileId: teacherId,
      isAdmin: false,
      isTeacher: true,
    });
    // No profile holds either address, so each attendee goes to createShadowUser.
    (findProfileByEmail as jest.Mock).mockResolvedValue(null);

    // Mock user_integrations query
    const mockSingleIntegration = jest.fn().mockResolvedValue({
      data: { access_token: 'mock-token', refresh_token: 'mock-refresh-token' },
      error: null,
    });

    mockSupabase.from.mockImplementation((table) => {
      if (table === 'user_integrations') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                single: mockSingleIntegration,
              }),
            }),
          }),
        };
      }
      if (table === 'profiles') {
        // createShadowUser authorizes the caller (must be admin/teacher) via
        // this exact query before ever looking for the student.
        return {
          select: () => ({
            eq: () => ({
              single: jest.fn().mockResolvedValue({
                data: { id: teacherId, is_admin: false, is_teacher: true },
                error: null,
              }),
            }),
          }),
        };
      }
      return { select: jest.fn().mockReturnThis() };
    });

    // 2. Mock Calendar Events
    const student1Email = 'student1@example.com';
    const student2Email = 'student2@example.com';

    mockCalendar.events.list.mockResolvedValue({
      data: {
        items: [
          {
            id: 'event-1',
            summary: 'Lesson with Student 1',
            // isGuitarLesson() only treats Calendly-booked events as guitar
            // lessons — gates on this marker in the description.
            description: 'Powered by Calendly.com',
            start: { dateTime: '2023-10-27T10:00:00Z' },
            attendees: [{ email: teacherEmail }, { email: student1Email }],
          },
          {
            id: 'event-2',
            summary: 'Lesson with Student 2',
            description: 'Powered by Calendly.com',
            start: { dateTime: '2023-10-27T11:00:00Z' },
            attendees: [{ email: student2Email }],
          },
          {
            id: 'event-3', // Irrelevant event (no student)
            summary: 'Lunch',
            start: { dateTime: '2023-10-27T12:00:00Z' },
            attendees: [{ email: teacherEmail }],
          },
        ],
      },
    });

    // 3. createShadowUser inserts a shadow profile (no sign-in account) per
    // new address, through createShadowStudent.
    // The id is made before the insert (the row is not read back), so the
    // tests learn it from the inserted row.
    const mockInsertProfile = jest.fn((_row: { email: string; id: string }) =>
      Promise.resolve({ error: null })
    );

    // upsert lesson mock (syncSingleEvent logic)
    const mockSelectLesson = jest.fn().mockResolvedValue({ data: null }); // No existing lesson
    const mockInsertLesson = jest.fn().mockResolvedValue({ error: null });
    const mockSelectLastLesson = jest
      .fn()
      .mockResolvedValue({ data: { lesson_teacher_number: 5 } });

    mockAdminSupabase.from.mockImplementation((table) => {
      if (table === 'profiles') return { insert: mockInsertProfile };
      if (table === 'lessons') {
        return {
          select: () => ({
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            eq: (_field: any, _val: any) => ({
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              eq: (_f2: any, _v2: any) => ({
                single: mockSelectLesson, // the caller's lesson for this event
                // for finding last lesson number
                order: () => ({
                  limit: () => ({
                    single: mockSelectLastLesson,
                  }),
                }),
              }),
            }),
          }),
          insert: mockInsertLesson,
          update: jest.fn().mockResolvedValue({ error: null }),
        };
      }
      return { select: jest.fn().mockReturnThis() };
    });

    // Act
    const result = await syncAllLessonsFromCalendar();

    // Assert
    expect(result.success).toBe(true);
    expect(result.count).toBe(2); // Should sync event-1 and event-2

    // Verify createShadowUser made a shadow profile for both students, and no
    // sign-in account
    const idFor: Record<string, string> = {};
    for (const email of [student1Email, student2Email]) {
      expect(mockInsertProfile).toHaveBeenCalledWith(
        expect.objectContaining({ email, is_shadow: true, user_id: null })
      );
      idFor[email] = mockInsertProfile.mock.calls.find(([row]) => row.email === email)![0].id;
    }
    expect(mockAdminSupabase.auth.admin.generateLink).not.toHaveBeenCalled();

    // Verify lessons were inserted
    expect(mockInsertLesson).toHaveBeenCalledTimes(2);
    expect(mockInsertLesson).toHaveBeenCalledWith(
      expect.objectContaining({
        google_event_id: 'event-1',
        student_id: idFor[student1Email],
      })
    );
    expect(mockInsertLesson).toHaveBeenCalledWith(
      expect.objectContaining({
        google_event_id: 'event-2',
        student_id: idFor[student2Email],
      })
    );
  });
});
