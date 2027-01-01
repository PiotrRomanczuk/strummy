/**
 * Who the preference actions refuse before they ask the database anything, and
 * what they answer when it fails. What they read and save for a real account:
 * app/actions/notification-preferences.rls.test.ts.
 */

import {
  getUserNotificationPreferences,
  updateNotificationPreference,
  updateAllNotificationPreferences,
} from '../notification-preferences';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: jest.fn() }));

const mockFrom = jest.fn();
jest.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({ from: (table: string) => mockFrom(table) }),
}));

jest.mock('next/cache', () => ({ revalidatePath: jest.fn() }));

type Session = Awaited<ReturnType<typeof getUserWithRolesSSR>>;

/** An invited student: profiles.id differs from the auth id (#1079). */
const PROFILE_ID = 'student-profile';
const AUTH_ID = 'account-of-student';

const signIn = (session: Partial<Session> = {}) =>
  jest.mocked(getUserWithRolesSSR).mockResolvedValue({
    user: { id: AUTH_ID } as Session['user'],
    profileId: PROFILE_ID,
    isAdmin: false,
    isTeacher: false,
    isStudent: true,
    isParent: false,
    isDevelopment: false,
    ...session,
  });

const read = (profileId: string) => getUserNotificationPreferences(profileId);
const switchOne = (profileId: string) =>
  updateNotificationPreference(profileId, 'lesson_reminder_24h', false);
const switchAll = (profileId: string) => updateAllNotificationPreferences(profileId, false);

const CANNOT_READ = 'Unauthorized: Cannot access other users preferences';
const CANNOT_WRITE = 'Unauthorized: Cannot modify other users preferences';

describe.each([
  ['reading', read, CANNOT_READ, 'Failed to fetch notification preferences'],
  ['switching one type', switchOne, CANNOT_WRITE, 'Failed to update notification preference'],
  ['switching all', switchAll, CANNOT_WRITE, 'Failed to update all notification preferences'],
])('%s', (_what, action, refusal, failure) => {
  beforeEach(() => {
    jest.clearAllMocks();
    signIn();
  });

  it('is refused to a visitor', async () => {
    signIn({ user: null, profileId: '' });

    expect(await action(PROFILE_ID)).toEqual({ success: false, error: 'Unauthorized' });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it.each([
    ["another person's profile id", 'somebody-else'],
    // The guard compares profile ids: the auth id is not a key of this table.
    ['their own auth id', AUTH_ID],
  ])('is refused for %s', async (_whose, id) => {
    expect(await action(id)).toEqual({ success: false, error: refusal });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('reports a database error as a failure, without its text', async () => {
    const answer = { data: null, error: { message: 'connection lost' } };
    const query = { select: () => query, eq: () => query, order: async () => answer };
    mockFrom.mockReturnValue({ ...query, upsert: async () => answer });

    expect(await action(PROFILE_ID)).toEqual({ success: false, error: failure });
  });
});

it('an admin reads the preferences of others but does not switch them', async () => {
  signIn({ isAdmin: true });

  for (const action of [switchOne, switchAll]) {
    expect(await action('somebody-else')).toEqual({ success: false, error: CANNOT_WRITE });
  }
  expect(mockFrom).not.toHaveBeenCalled();
});
