/**
 * The admin lockout actions under real sessions (`actAs`), on the dev stack:
 * only an admin lists locked accounts or clears a lock, and a refused call
 * leaves the lock in place. Both actions write through the admin client, so
 * the role check in the action is the only thing standing in front of it.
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
import { getLockedAccounts, unlockAccount } from './lockout';

const LOCKED_UNTIL = '2999-01-01T00:00:00+00:00';

describeIfRls('admin lockout actions — admin only, on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Omit<SeededUser, 'client'>;

  const lockOf = async (profileId: string) => {
    const { data } = await fx.service
      .from('profiles')
      .select('failed_login_attempts, locked_until')
      .eq('id', profileId)
      .single();
    return data as { failed_login_attempts: number; locked_until: string | null };
  };
  const lockStudent = () =>
    updateRow(fx.service, 'profiles', fx.studentA1.id, {
      failed_login_attempts: 5,
      locked_until: LOCKED_UNTIL,
    });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', `lockout-${Date.now()}`, {
      is_development: false,
    });
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  beforeEach(lockStudent);

  afterAll(async () => {
    if (!fx) return;
    if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    await fx.cleanup();
  });

  it('refuses an anonymous caller and keeps the lock', async () => {
    actAsAnonymous();
    await expect(getLockedAccounts()).resolves.toEqual({ success: false, error: 'Unauthorized' });
    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({
      success: false,
      error: 'Unauthorized',
    });
    expect((await lockOf(fx.studentA1.id)).locked_until).not.toBeNull();
  });

  it('refuses a teacher, even for their own student, and keeps the lock', async () => {
    await actAs(fx.teacherA);
    await expect(getLockedAccounts()).resolves.toEqual({ success: false, error: 'Forbidden' });
    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({
      success: false,
      error: 'Forbidden',
    });
    expect((await lockOf(fx.studentA1.id)).failed_login_attempts).toBe(5);
  });

  it('refuses the locked student unlocking themselves', async () => {
    await actAs(fx.studentA1);
    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({
      success: false,
      error: 'Forbidden',
    });
    expect((await lockOf(fx.studentA1.id)).locked_until).not.toBeNull();
  });

  it('lets an admin list the locked account and clear both counters', async () => {
    await actAs(admin);
    const listed = await getLockedAccounts();
    expect(listed.success).toBe(true);
    expect(listed.accounts?.map((a) => a.id)).toContain(fx.studentA1.id);

    await expect(unlockAccount(fx.studentA1.id)).resolves.toEqual({ success: true });
    expect(await lockOf(fx.studentA1.id)).toEqual({
      failed_login_attempts: 0,
      locked_until: null,
    });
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
          old: expect.objectContaining({ failed_login_attempts: 5, locked_until: LOCKED_UNTIL }),
          new: expect.objectContaining({ failed_login_attempts: 0 }),
        },
      },
    ]);
  });

  it('unlocks a demo account too, although an admin does not see demo accounts', async () => {
    await updateRow(fx.service, 'profiles', fx.studentB1.id, {
      is_development: true,
      failed_login_attempts: 5,
      locked_until: LOCKED_UNTIL,
    });
    await actAs(admin);
    await expect(unlockAccount(fx.studentB1.id)).resolves.toEqual({ success: true });
    expect(await lockOf(fx.studentB1.id)).toEqual({ failed_login_attempts: 0, locked_until: null });
  });
});
