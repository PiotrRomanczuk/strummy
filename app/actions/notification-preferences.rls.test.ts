/**
 * The notification switches of a real account, through the actions behind the
 * settings page: what they show, what they save, and that nobody reaches another
 * person's. A new profile gets rows only for the types
 * `initialize_notification_preferences()` knows, so the newer ones start without one.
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
  type RlsRole,
} from '@/lib/testing/rls';
import { NOTIFICATION_TYPE_INFO } from '@/types/notifications';
import {
  getUserNotificationPreferences,
  updateAllNotificationPreferences,
  updateNotificationPreference,
} from './notification-preferences';

/** A type without a row in a new account, and one with. */
const NEWER_TYPE = 'theory_question_answered';
const TYPE = 'lesson_recap';
const ALL_TYPES = Object.keys(NOTIFICATION_TYPE_INFO).sort();

describeIfRls('notification switches', () => {
  type Account = Awaited<ReturnType<typeof createRlsUser>>;
  let service: ReturnType<typeof createServiceClient>;
  let student: Account;
  let other: Account;
  let admin: Account;
  const accounts: Account[] = [];

  const signIn = ({ email }: Account) => actAs({ email, password: RLS_TEST_PASSWORD });

  const stored = async ({ id }: Account) => {
    const { data, error } = await service
      .from('notification_preferences')
      .select('notification_type, enabled')
      .eq('profile_id', id);
    if (error) throw new Error(`notification_preferences: ${error.message}`);
    return Object.fromEntries(data.map((row) => [row.notification_type, row.enabled]));
  };

  /** What the settings page lists for this person. */
  const shown = async ({ id }: Account) => {
    const { success, data } = await getUserNotificationPreferences(id);
    expect(success).toBe(true);
    expect(data!.map((row) => row.notification_type).sort()).toEqual(ALL_TYPES);
    expect(new Set(data!.map((row) => row.profile_id))).toEqual(new Set([id]));
    // The list keys on the id, also for a type that has no row yet.
    expect(new Set(data!.map((row) => row.id)).size).toBe(ALL_TYPES.length);
    return Object.fromEntries(data!.map((row) => [row.notification_type, row.enabled]));
  };

  beforeAll(async () => {
    service = createServiceClient();
    const tag = `switches-${Date.now().toString(36)}`;
    const account = async (role: RlsRole, label: string) => {
      const user = await createRlsUser(service, role, `${label}-${tag}`, { is_development: false });
      accounts.push(user);
      return user;
    };
    student = await account('student', 'own');
    other = await account('student', 'other');
    admin = await account('admin', 'admin');
  }, 60_000);

  beforeEach(() => signIn(student));

  afterAll(async () => {
    const failures: string[] = [];
    for (const { userId } of accounts) {
      const { error } = await service.auth.admin.deleteUser(userId);
      if (error) failures.push(error.message);
    }
    if (failures.length > 0) throw new Error(`cleanup failed: ${failures.join(', ')}`);
  });

  it('shows a type without a row as on, and stores it once it is switched', async () => {
    expect(await stored(student)).not.toHaveProperty(NEWER_TYPE);
    expect(await shown(student)).toMatchObject({ [NEWER_TYPE]: true });

    expect(await updateNotificationPreference(student.id, NEWER_TYPE, false)).toEqual({
      success: true,
    });

    expect(await stored(student)).toMatchObject({ [NEWER_TYPE]: false });
    expect(await shown(student)).toMatchObject({ [NEWER_TYPE]: false });
  });

  it('switches one type off and on again, and no other', async () => {
    const before = await stored(student);
    expect(before).toMatchObject({ [TYPE]: true });

    for (const enabled of [false, true]) {
      expect(await updateNotificationPreference(student.id, TYPE, enabled)).toEqual({
        success: true,
      });
      expect(await stored(student)).toEqual({ ...before, [TYPE]: enabled });
      expect(await shown(student)).toMatchObject({ [TYPE]: enabled });
    }
  });

  it.each([false, true])('"all" set to %s reaches every type, of this person only', async (on) => {
    const others = await stored(other);

    expect(await updateAllNotificationPreferences(student.id, on)).toEqual({ success: true });

    const everyType = Object.fromEntries(ALL_TYPES.map((type) => [type, on]));
    expect(await stored(student)).toEqual(everyType);
    expect(await stored(other)).toEqual(others);
  });

  // The account id is not the profile id: the two differ for every real account.
  it.each([
    ["another student's", () => other.id],
    ['their own account id', () => student.userId],
  ])('a student reads and switches nothing under %s', async (_whose, id) => {
    expect(id()).not.toBe(student.id);
    const before = await stored(other);

    expect(await getUserNotificationPreferences(id())).toMatchObject({ success: false });
    expect(await updateNotificationPreference(id(), TYPE, false)).toMatchObject({ success: false });
    expect(await updateAllNotificationPreferences(id(), false)).toMatchObject({ success: false });

    expect(await stored(other)).toEqual(before);
  });

  it("an admin reads a student's switches, and cannot change them", async () => {
    await updateNotificationPreference(student.id, TYPE, false);
    const before = await stored(student);
    await signIn(admin);

    expect(await shown(student)).toMatchObject(before);
    expect(await updateNotificationPreference(student.id, TYPE, true)).toMatchObject({
      success: false,
    });
    expect(await stored(student)).toEqual(before);
  });
});
