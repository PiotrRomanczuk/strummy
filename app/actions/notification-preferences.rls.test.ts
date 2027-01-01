/**
 * The notification switches of a real account: the actions behind the settings
 * page save a type that has no row yet. A new profile gets rows only for the
 * types `initialize_notification_preferences()` knows, so the newer ones start
 * without one. The mocked unit tests cannot show that RLS lets the row in.
 *
 * @see app/actions/notification-preferences.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  RLS_TEST_PASSWORD,
} from '@/lib/testing/rls';
import { NOTIFICATION_TYPE_INFO } from '@/types/notifications';
import {
  getUserNotificationPreferences,
  updateAllNotificationPreferences,
  updateNotificationPreference,
} from './notification-preferences';

const TYPE = 'theory_question_answered';

describeIfRls('notification switches without a row', () => {
  let service: ReturnType<typeof createServiceClient>;
  let student: Awaited<ReturnType<typeof createRlsUser>>;

  const stored = async () => {
    const { data, error } = await service
      .from('notification_preferences')
      .select('notification_type, enabled')
      .eq('profile_id', student.id);
    if (error) throw new Error(`notification_preferences: ${error.message}`);
    return new Map(data.map((row) => [row.notification_type as string, row.enabled as boolean]));
  };
  const shown = async () => {
    const { data } = await getUserNotificationPreferences(student.id);
    return data?.find((row) => row.notification_type === TYPE)?.enabled;
  };

  beforeAll(async () => {
    service = createServiceClient();
    const tag = `switches-${Date.now().toString(36)}`;
    student = await createRlsUser(service, 'student', tag, { is_development: false });
    await actAs({ email: student.email, password: RLS_TEST_PASSWORD });
  }, 60_000);

  afterAll(async () => {
    if (!student) return;
    const { error } = await service.auth.admin.deleteUser(student.userId);
    if (error) throw new Error(`cleanup failed: ${error.message}`);
  });

  it('shows the type as on, and stores it once it is switched', async () => {
    expect((await stored()).has(TYPE)).toBe(false);
    expect(await shown()).toBe(true);

    expect(await updateNotificationPreference(student.id, TYPE, false)).toEqual({ success: true });

    expect((await stored()).get(TYPE)).toBe(false);
    expect(await shown()).toBe(false);
  });

  it('"all off" reaches every type', async () => {
    expect(await updateAllNotificationPreferences(student.id, false)).toEqual({ success: true });

    const rows = await stored();
    expect([...rows.keys()].sort()).toEqual(Object.keys(NOTIFICATION_TYPE_INFO).sort());
    expect([...rows.values()]).not.toContain(true);
  });
});
