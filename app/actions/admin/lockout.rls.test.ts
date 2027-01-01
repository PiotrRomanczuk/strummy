/**
 * The admin lockout actions under real sessions (`actAs`), on the dev stack:
 * only an admin lists locked accounts or clears a lock, and a refused call
 * leaves the lock in place. Both actions work through the admin client, so the
 * role check in the action is what decides.
 *
 * @see app/actions/admin/lockout.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { checkAccountLockout, recordFailedAttempt } from '@/lib/auth/account-lockout';
import { getLockedAccounts, unlockAccount } from './lockout';

const PLACES = ['203.0.113.7', '2001:db8::7'];
type Person = { id: string; email: string };

describeIfRls('admin lockout actions — admin only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Omit<SeededUser, 'client'>;

  const placesOf = ({ email }: Person) => PLACES.map((ip) => `${email}:${ip}`);
  /** In how many of the places the person is locked. */
  const lockedPlaces = async (person: Person) => {
    const states = await Promise.all(placesOf(person).map(checkAccountLockout));
    return states.filter((state) => state.locked).length;
  };
  const forget = async (...people: Person[]) => {
    const { error } = await fx.service
      .from('auth_rate_limits')
      .delete()
      .in('identifier', people.flatMap(placesOf));
    if (error) throw new Error(error.message);
  };
  /** Five wrong passwords in each place. */
  const lock = async (person: Person) => {
    await forget(person);
    const attempts = Array.from({ length: 5 }, () => placesOf(person)).flat();
    await Promise.all(attempts.map(recordFailedAttempt));
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `lockout-${Date.now()}`, {
      is_development: false,
    });
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  beforeEach(() => lock(fx.studentA1));

  afterAll(async () => {
    if (!fx) return;
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await forget(fx.studentA1, fx.studentB1);
    await fx.cleanup();
  });

  it('refuses an anonymous caller and keeps the lock', async () => {
    actAsAnonymous();
    await expect(getLockedAccounts()).resolves.toEqual({ success: false, error: 'Unauthorized' });
    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({
      success: false,
      error: 'Unauthorized',
    });
    expect(await lockedPlaces(fx.studentA1)).toBe(2);
  });

  it('refuses a teacher, even for their own student, and keeps the lock', async () => {
    await actAs(fx.teacherA);
    await expect(getLockedAccounts()).resolves.toEqual({ success: false, error: 'Forbidden' });
    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({
      success: false,
      error: 'Forbidden',
    });
    expect(await lockedPlaces(fx.studentA1)).toBe(2);
  });

  it('refuses the locked student unlocking themselves', async () => {
    await actAs(fx.studentA1);
    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({
      success: false,
      error: 'Forbidden',
    });
    expect(await lockedPlaces(fx.studentA1)).toBe(2);
  });

  it('lets an admin list the locked account and open it in every place', async () => {
    await actAs(admin);
    const listed = await getLockedAccounts();
    expect(listed.success).toBe(true);
    expect(listed.accounts?.filter((a) => a.id === fx.studentA1.id)).toEqual([
      expect.objectContaining({ email: fx.studentA1.email, failedLoginAttempts: 10 }),
    ]);

    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({ success: true });
    expect(await lockedPlaces(fx.studentA1)).toBe(0);
  });

  it('the audit log names the admin who unlocked the account', async () => {
    await actAs(admin);
    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({ success: true });
    const { data } = await fx.service
      .from('audit_log')
      .select('actor_id, changes')
      .eq('entity_type', 'profile')
      .eq('entity_id', fx.studentA1.id)
      .order('created_at', { ascending: false })
      .limit(1);
    expect(data).toEqual([
      {
        actor_id: admin.id,
        changes: {
          old: { failed_login_attempts: 10 },
          new: { failed_login_attempts: 0 },
        },
      },
    ]);
  });

  it('unlocks a demo account too, although an admin does not see demo accounts', async () => {
    await updateRow(fx.service, 'profiles', fx.studentB1.id, { is_development: true });
    await lock(fx.studentB1);
    await actAs(admin);
    await expect(unlockAccount(fx.studentB1.id)).resolves.toEqual({ success: true });
    expect(await lockedPlaces(fx.studentB1)).toBe(0);
  });
});
