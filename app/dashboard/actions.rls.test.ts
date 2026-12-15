/**
 * The dashboard user actions under real sessions (`actAs`), on the dev stack.
 * Each of them writes through the admin client, so the action gate and the
 * invite scope are the only checks between a caller and the write: anonymous
 * callers, students and another teacher are refused, and nothing is written.
 *
 * The mocked suites in app/actions/__tests__/dashboard-actions*.test.ts cover
 * the branches; this one shows the real session and profile lookup.
 *
 * @see app/dashboard/actions.ts
 * @see lib/auth/action-auth.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  seedTwoTeachers,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  createShadowUser,
  deleteUser,
  inviteShadowUser,
  inviteUser,
  sendUserInvite,
} from './actions';

describeIfRls('dashboard user actions — the action gate, on the real database', () => {
  let fx: TwoTeacherFixture;
  let shadowId: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const shadowEmail = `rls-dash-shadow-${token}@example.com`;
  const strangerEmail = `rls-dash-invite-${token}@example.com`;

  const profileRow = async (id: string) => {
    const { data } = await fx.service
      .from('profiles')
      .select('is_active, invite_email')
      .eq('id', id)
      .single();
    return data as { is_active: boolean | null; invite_email: string | null };
  };
  const profilesWith = async (email: string) => {
    const { count } = await fx.service
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .or(`email.eq.${email},invite_email.eq.${email}`);
    return count;
  };
  /** The audit line is written without await; wait for it so cleanup finds it. */
  const auditLine = async (email: string) => {
    for (let tries = 0; tries < 20; tries++) {
      const { count } = await fx.service
        .from('auth_events')
        .select('id', { count: 'exact', head: true })
        .eq('user_email', email);
      if (count) return count;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return 0;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Teacher A's own shadow student, made through the action itself: the
    // refusals below are not blanket.
    await actAs(fx.teacherA);
    shadowId = (await createShadowUser(shadowEmail)).userId;
    expect(await auditLine(shadowEmail)).toBe(1);
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    await fx.service.from('auth_events').delete().in('user_email', [shadowEmail, strangerEmail]);
    if (shadowId) await fx.service.from('profiles').delete().eq('id', shadowId);
    await fx.cleanup();
  });

  it('refuses an anonymous caller on every writing action', async () => {
    actAsAnonymous();
    const auth = 'Unauthorized: Authentication required';
    await expect(createShadowUser(strangerEmail)).rejects.toThrow('Unauthorized');
    await expect(inviteUser(strangerEmail, 'X', 'admin')).rejects.toThrow(auth);
    await expect(sendUserInvite(shadowId)).rejects.toThrow(auth);
    await expect(inviteShadowUser(shadowId, strangerEmail)).rejects.toThrow(auth);
    await expect(deleteUser(fx.studentA1.id)).rejects.toThrow('Unauthorized');
    expect(await profilesWith(strangerEmail)).toBe(0);
    expect(await profileRow(fx.studentA1.id)).toEqual(expect.objectContaining({ is_active: true }));
  });

  it('refuses a student', async () => {
    await actAs(fx.studentA1);
    await expect(createShadowUser(strangerEmail)).rejects.toThrow(
      'Only teachers and admins can create shadow users'
    );
    await expect(inviteShadowUser(shadowId, strangerEmail)).rejects.toThrow(
      'Only admins and teachers can send invites'
    );
    await expect(inviteUser(strangerEmail, 'X', 'admin')).rejects.toThrow(
      'Only admins can invite users'
    );
    await expect(deleteUser(fx.teacherA.id)).rejects.toThrow('Admin access required');
    expect(await profilesWith(strangerEmail)).toBe(0);
    expect(await profileRow(fx.teacherA.id)).toEqual(expect.objectContaining({ is_active: true }));
  });

  it("refuses teacher B on teacher A's student, and nothing changes", async () => {
    await actAs(fx.teacherB);
    const before = await profileRow(shadowId);
    await expect(inviteShadowUser(shadowId, strangerEmail)).rejects.toThrow(
      'You can only invite your own students'
    );
    await expect(sendUserInvite(fx.studentA1.id)).rejects.toThrow(
      'You can only invite your own students'
    );
    await expect(deleteUser(fx.studentA1.id)).rejects.toThrow('Admin access required');
    await expect(inviteUser(strangerEmail, 'X', 'teacher')).rejects.toThrow(
      'Only admins can invite users'
    );
    expect(await profileRow(shadowId)).toEqual(before);
    expect(await profileRow(fx.studentA1.id)).toEqual(expect.objectContaining({ is_active: true }));
    expect(await profilesWith(strangerEmail)).toBe(0);
  });
});
