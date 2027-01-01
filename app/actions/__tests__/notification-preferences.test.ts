/**
 * Notification Preferences Server Actions Tests
 *
 * Tests the notification preferences management server actions:
 * - getUserNotificationPreferences
 * - updateNotificationPreference
 * - updateAllNotificationPreferences
 *
 * @see app/actions/notification-preferences.ts
 */

import {
  getUserNotificationPreferences,
  updateNotificationPreference,
  updateAllNotificationPreferences,
} from '../notification-preferences';
import { NOTIFICATION_TYPE_INFO, NotificationType } from '@/types/notifications';

// Mock getUserWithRolesSSR
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/lib/getUserWithRolesSSR', () => ({
  getUserWithRolesSSR: jest.fn(() => Promise.resolve({ isDevelopment: false })),
}));

const mockGetUserWithRolesSSR = getUserWithRolesSSR as jest.MockedFunction<
  typeof getUserWithRolesSSR
>;

type RolesSSRResult = Awaited<ReturnType<typeof getUserWithRolesSSR>>;

const mockRolesUser = (
  userId: string | null,
  opts: { isAdmin?: boolean; isDevelopment?: boolean } = {}
) => {
  const result = {
    user: userId ? ({ id: `auth-${userId}` } as RolesSSRResult['user']) : null,
    // A claimed shadow profile: profiles.id differs from the auth id. The
    // actions must authorise and filter by the profile id.
    profileId: userId ?? '',
    isAdmin: opts.isAdmin ?? false,
    isTeacher: false,
    isStudent: false,
    isParent: false,
    isDevelopment: opts.isDevelopment ?? false,
  } as RolesSSRResult;
  mockGetUserWithRolesSSR.mockResolvedValueOnce(result);
};

// Mock createClient
const mockSupabaseClient = {
  auth: {
    getUser: jest.fn(),
  },
  from: jest.fn(),
};

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(() => Promise.resolve(mockSupabaseClient)),
}));

// Mock revalidatePath
jest.mock('next/cache', () => ({
  revalidatePath: jest.fn(),
}));

// Helper functions for test setup
const mockPreferences = [
  {
    id: 'pref-1',
    profile_id: 'user-123',
    notification_type: 'lesson_reminder_24h' as NotificationType,
    enabled: true,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  },
  {
    id: 'pref-2',
    profile_id: 'user-123',
    notification_type: 'lesson_recap' as NotificationType,
    enabled: false,
    created_at: '2024-01-01T00:00:00Z',
    updated_at: '2024-01-01T00:00:00Z',
  },
];

const mockAuthUser = (userId: string | null) => {
  mockSupabaseClient.auth.getUser.mockResolvedValueOnce({
    data: { user: userId ? { id: userId } : null },
  });
};

const mockPreferencesQuery = (data: unknown, error: unknown = null) => {
  const mockSelect = jest.fn().mockReturnThis();
  const mockEq = jest.fn().mockReturnThis();
  const mockOrder = jest.fn().mockResolvedValueOnce({ data, error });

  mockSupabaseClient.from.mockReturnValueOnce({
    select: mockSelect,
    eq: mockEq,
    order: mockOrder,
  });

  return { mockSelect, mockEq, mockOrder };
};

const mockUpsertQuery = (error: unknown = null) => {
  const mockUpsert = jest.fn().mockResolvedValueOnce({ error });
  mockSupabaseClient.from.mockReturnValueOnce({ upsert: mockUpsert });
  return mockUpsert;
};

const ON_CONFLICT = { onConflict: 'profile_id,notification_type' };
const ALL_TYPES = Object.keys(NOTIFICATION_TYPE_INFO) as NotificationType[];

/** The rows an "all on / all off" writes: one per type, also for types without a row. */
const allRows = (profileId: string, enabled: boolean) =>
  ALL_TYPES.map((type) => ({ profile_id: profileId, notification_type: type, enabled }));

describe('notification-preferences actions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('getUserNotificationPreferences', () => {
    it('should fetch preferences for authenticated user requesting their own preferences', async () => {
      mockRolesUser('user-123');
      const { mockSelect, mockEq, mockOrder } = mockPreferencesQuery(mockPreferences);

      const result = await getUserNotificationPreferences('user-123');

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('notification_preferences');
      expect(mockSelect).toHaveBeenCalledWith(
        'id, profile_id, notification_type, enabled, created_at, updated_at'
      );
      expect(mockEq).toHaveBeenCalledWith('profile_id', 'user-123');
      expect(mockOrder).toHaveBeenCalledWith('notification_type', { ascending: true });
      expect(result.success).toBe(true);
      expect(result.data?.slice(0, 2)).toEqual(mockPreferences);
    });

    it('lists a type without a row as switched on, once each', async () => {
      mockRolesUser('user-123');
      mockPreferencesQuery(mockPreferences);

      const { data } = await getUserNotificationPreferences('user-123');

      expect(data?.map((row) => row.notification_type).sort()).toEqual([...ALL_TYPES].sort());
      expect(new Set(data?.map((row) => row.id)).size).toBe(ALL_TYPES.length);
      expect(data?.find((row) => row.notification_type === 'theory_question_answered')).toEqual(
        expect.objectContaining({ profile_id: 'user-123', enabled: true })
      );
      expect(data?.find((row) => row.notification_type === 'lesson_recap')?.enabled).toBe(false);
    });

    it('should allow admin to fetch another users preferences', async () => {
      mockRolesUser('admin-123', { isAdmin: true });
      mockPreferencesQuery(mockPreferences);

      const result = await getUserNotificationPreferences('user-123');

      expect(result.success).toBe(true);
      expect(result.data).toEqual(expect.arrayContaining(mockPreferences));
    });

    it('should deny non-admin user from fetching another users preferences', async () => {
      mockRolesUser('user-456', { isAdmin: false });

      const result = await getUserNotificationPreferences('user-123');

      expect(result).toEqual({
        success: false,
        error: 'Unauthorized: Cannot access other users preferences',
      });
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    });

    it('should return unauthorized when user is not authenticated', async () => {
      mockRolesUser(null);

      const result = await getUserNotificationPreferences('user-123');

      expect(result).toEqual({ success: false, error: 'Unauthorized' });
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    });

    it('should handle database errors', async () => {
      mockRolesUser('user-123');
      mockPreferencesQuery(null, { message: 'Database error' });

      const result = await getUserNotificationPreferences('user-123');

      expect(result).toEqual({
        success: false,
        error: 'Failed to fetch notification preferences',
      });
    });
  });

  describe('updateNotificationPreference', () => {
    it('should update preference when user updates their own preference', async () => {
      mockRolesUser('user-123');
      const mockUpsert = mockUpsertQuery();

      const result = await updateNotificationPreference('user-123', 'lesson_reminder_24h', false);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('notification_preferences');
      expect(mockUpsert).toHaveBeenCalledWith(
        [{ profile_id: 'user-123', notification_type: 'lesson_reminder_24h', enabled: false }],
        ON_CONFLICT
      );
      expect(result).toEqual({ success: true });
    });

    it('should enable a previously disabled preference', async () => {
      mockRolesUser('user-123');
      const mockUpsert = mockUpsertQuery();

      const result = await updateNotificationPreference('user-123', 'weekly_progress_digest', true);

      expect(mockUpsert).toHaveBeenCalledWith(
        [{ profile_id: 'user-123', notification_type: 'weekly_progress_digest', enabled: true }],
        ON_CONFLICT
      );
      expect(result).toEqual({ success: true });
    });

    it('should deny user from updating another users preference', async () => {
      mockRolesUser('user-456');

      const result = await updateNotificationPreference('user-123', 'lesson_reminder_24h', false);

      expect(result).toEqual({
        success: false,
        error: 'Unauthorized: Cannot modify other users preferences',
      });
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    });

    it('should return unauthorized when user is not authenticated', async () => {
      mockRolesUser(null);

      const result = await updateNotificationPreference('user-123', 'lesson_reminder_24h', false);

      expect(result).toEqual({ success: false, error: 'Unauthorized' });
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    });

    it('should handle database errors', async () => {
      mockRolesUser('user-123');
      mockUpsertQuery({ message: 'Update failed' });

      const result = await updateNotificationPreference('user-123', 'lesson_reminder_24h', false);

      expect(result).toEqual({
        success: false,
        error: 'Failed to update notification preference',
      });
    });

    it('should handle various notification types', async () => {
      const types: NotificationType[] = [
        'lesson_reminder_24h',
        'assignment_created',
        'teacher_daily_summary',
      ];

      for (const type of types) {
        jest.clearAllMocks();
        mockRolesUser('user-123');
        const mockUpsert = mockUpsertQuery();

        const result = await updateNotificationPreference('user-123', type, true);

        expect(mockUpsert).toHaveBeenCalledWith(
          [{ profile_id: 'user-123', notification_type: type, enabled: true }],
          ON_CONFLICT
        );
        expect(result).toEqual({ success: true });
      }
    });
  });

  describe('updateAllNotificationPreferences', () => {
    it('should enable all preferences for user', async () => {
      mockRolesUser('user-123');
      const mockUpsert = mockUpsertQuery();

      const result = await updateAllNotificationPreferences('user-123', true);

      expect(mockSupabaseClient.from).toHaveBeenCalledWith('notification_preferences');
      expect(mockUpsert).toHaveBeenCalledWith(allRows('user-123', true), ON_CONFLICT);
      expect(result).toEqual({ success: true });
    });

    it('should disable all preferences for user', async () => {
      mockRolesUser('user-123');
      const mockUpsert = mockUpsertQuery();

      const result = await updateAllNotificationPreferences('user-123', false);

      expect(mockUpsert).toHaveBeenCalledWith(allRows('user-123', false), ON_CONFLICT);
      expect(result).toEqual({ success: true });
    });

    it('should deny user from updating another users preferences', async () => {
      mockRolesUser('user-456');

      const result = await updateAllNotificationPreferences('user-123', true);

      expect(result).toEqual({
        success: false,
        error: 'Unauthorized: Cannot modify other users preferences',
      });
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    });

    it('should return unauthorized when user is not authenticated', async () => {
      mockRolesUser(null);

      const result = await updateAllNotificationPreferences('user-123', true);

      expect(result).toEqual({ success: false, error: 'Unauthorized' });
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    });

    it('should handle database errors', async () => {
      mockRolesUser('user-123');
      mockUpsertQuery({ message: 'Bulk update failed' });

      const result = await updateAllNotificationPreferences('user-123', true);

      expect(result).toEqual({
        success: false,
        error: 'Failed to update all notification preferences',
      });
    });

    it('should toggle from all enabled to all disabled', async () => {
      mockRolesUser('user-123');
      const mockUpsert1 = mockUpsertQuery();

      const result1 = await updateAllNotificationPreferences('user-123', true);
      expect(result1).toEqual({ success: true });
      expect(mockUpsert1).toHaveBeenCalledWith(allRows('user-123', true), ON_CONFLICT);

      mockRolesUser('user-123');
      const mockUpsert2 = mockUpsertQuery();

      const result2 = await updateAllNotificationPreferences('user-123', false);
      expect(result2).toEqual({ success: true });
      expect(mockUpsert2).toHaveBeenCalledWith(allRows('user-123', false), ON_CONFLICT);
    });
  });

  // #1079: an invited student's profiles.id differs from their auth id. The
  // guard must compare profile ids — the auth id is not a key of this table.
  describe('invited student (profile id ≠ auth id)', () => {
    it('reads and writes their own preferences by profile id', async () => {
      mockRolesUser('student-profile');
      const { mockEq } = mockPreferencesQuery(mockPreferences);
      await expect(getUserNotificationPreferences('student-profile')).resolves.toMatchObject({
        success: true,
        data: expect.arrayContaining(mockPreferences),
      });
      expect(mockEq).toHaveBeenCalledWith('profile_id', 'student-profile');

      mockRolesUser('student-profile');
      const mockUpsert = mockUpsertQuery();
      await expect(
        updateNotificationPreference('student-profile', 'lesson_reminder_24h', false)
      ).resolves.toEqual({ success: true });
      expect(mockUpsert).toHaveBeenCalledWith(
        [
          {
            profile_id: 'student-profile',
            notification_type: 'lesson_reminder_24h',
            enabled: false,
          },
        ],
        ON_CONFLICT
      );

      mockRolesUser('student-profile');
      const mockBulkUpsert = mockUpsertQuery();
      await expect(updateAllNotificationPreferences('student-profile', true)).resolves.toEqual({
        success: true,
      });
      expect(mockBulkUpsert).toHaveBeenCalledWith(allRows('student-profile', true), ON_CONFLICT);
    });

    it('does not accept their auth id in place of the profile id', async () => {
      const accountId = 'account-of-student';
      mockRolesUser('student-profile');
      await expect(getUserNotificationPreferences(accountId)).resolves.toMatchObject({
        success: false,
      });
      mockRolesUser('student-profile');
      await expect(
        updateNotificationPreference(accountId, 'lesson_reminder_24h', false)
      ).resolves.toMatchObject({ success: false });
      mockRolesUser('student-profile');
      await expect(updateAllNotificationPreferences(accountId, false)).resolves.toMatchObject({
        success: false,
      });
      expect(mockSupabaseClient.from).not.toHaveBeenCalled();
    });
  });
});
