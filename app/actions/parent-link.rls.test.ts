/**
 * Linking a parent to a student — the real server actions under real sessions
 * (`actAs`), on the dev stack.
 *
 * These actions write profiles with the SERVICE ROLE (`profiles_update_own`
 * lets a teacher change no one else's row), so `requireStudentsTeacher` →
 * `canActOnStudent` → `teacher_teaches_student` (#1261, #1258) is the whole
 * access control: a parent linked here sees the child's lessons and homework.
 * The mocked parent-link.test.ts proves the branching; this file proves the
 * check holds against the real database, and that a refusal writes nothing.
 * The success path of `inviteParent` sends a real invite e-mail, so it is not
 * run here; `unlinkParent` proves the positive case instead.
 *
 * @see app/actions/parent-link.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  describeIfRls,
  rlsUserMetadata,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { inviteParent, resendParentInvite, unlinkParent } from './parent-link';

const NOT_YOURS = { error: 'You can only manage parents of your own students' };

describeIfRls('parent-link actions — only the student’s own teacher, on the real database', () => {
  let fx: TwoTeacherFixture;
  let parentId: string;
  const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const parentEmail = `rls-parent-${token}@guitarcrm.local`;
  const newParentEmail = `rls-parent-new-${token}@guitarcrm.local`;

  const parentOf = async (studentId: string) => {
    const { data } = await fx.service
      .from('profiles')
      .select('parent_id')
      .eq('id', studentId)
      .single();
    return (data as { parent_id: string | null }).parent_id;
  };
  const profilesWithInvite = async (email: string) => {
    const { count } = await fx.service
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('invite_email', email);
    return count;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    // A placeholder (shadow) parent, as inviteParent makes them: no auth user.
    parentId = await seedRow(fx.service, 'profiles', {
      full_name: `RLS parent ${token}`,
      invite_email: parentEmail,
      is_shadow: true,
      is_parent: true,
    });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parentId });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // Shadow profiles have no auth user, so neither cleanup() nor the sweep removes them.
    await fx.service.from('profiles').update({ parent_id: null }).eq('id', fx.studentA1.id);
    await fx.service.from('profiles').delete().in('invite_email', [parentEmail, newParentEmail]);
    await fx.cleanup();
  });

  it('an anonymous caller is refused and nothing changes', async () => {
    actAsAnonymous();
    await expect(unlinkParent({ studentId: fx.studentA1.id })).resolves.toEqual({
      error: 'Unauthorized',
    });
    expect(await parentOf(fx.studentA1.id)).toBe(parentId);
  });

  it('a student cannot manage parents — not even on their own record', async () => {
    await actAs(fx.studentA1);
    const refused = { error: 'Only teachers and admins can link parents' };
    await expect(unlinkParent({ studentId: fx.studentA1.id })).resolves.toEqual(refused);
    await expect(
      inviteParent({ studentId: fx.studentA1.id, fullName: 'RLS Parent', email: newParentEmail })
    ).resolves.toEqual(refused);
    expect(await parentOf(fx.studentA1.id)).toBe(parentId);
    expect(await profilesWithInvite(newParentEmail)).toBe(0);
  });

  it("teacher B cannot invite a parent for teacher A's student, and no parent profile appears", async () => {
    await actAs(fx.teacherB);
    await expect(
      inviteParent({ studentId: fx.studentA1.id, fullName: 'RLS Parent', email: newParentEmail })
    ).resolves.toEqual(NOT_YOURS);
    expect(await profilesWithInvite(newParentEmail)).toBe(0);
    expect(await parentOf(fx.studentA1.id)).toBe(parentId);
  });

  it("teacher B can neither re-send nor remove the parent link of teacher A's student", async () => {
    await actAs(fx.teacherB);
    await expect(resendParentInvite({ studentId: fx.studentA1.id })).resolves.toEqual(NOT_YOURS);
    await expect(unlinkParent({ studentId: fx.studentA1.id })).resolves.toEqual(NOT_YOURS);
    expect(await parentOf(fx.studentA1.id)).toBe(parentId);
  });

  // Owner decision, 2026-12-24: an admin activates the person first.
  it.each([
    ['with an account', true],
    ['who never had an account', false],
  ])('refuses a deactivated person %s as the parent, and changes nothing', async (_who, isUser) => {
    const email = `rls-parent-off-${isUser}-${token}@guitarcrm.local`;
    const off = { is_active: false, deleted_at: new Date().toISOString(), is_parent: false };
    let userId: string | null = null;
    if (isUser) {
      const { data, error } = await fx.service.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: rlsUserMetadata(),
      });
      expect(error).toBeNull();
      userId = data.user!.id;
      await fx.service.from('profiles').update(off).eq('user_id', userId);
    } else {
      await seedRow(fx.service, 'profiles', { ...off, invite_email: email, is_shadow: true });
    }
    const person = async () =>
      (
        await fx.service
          .from('profiles')
          .select('*')
          .eq(isUser ? 'email' : 'invite_email', email)
      ).data;
    const account = async () =>
      userId && (await fx.service.auth.admin.getUserById(userId)).data.user;
    try {
      const before = [await person(), await account(), await parentOf(fx.studentA1.id)];
      expect(before[0]).toHaveLength(1);
      await actAs(fx.teacherA);

      await expect(
        inviteParent({ studentId: fx.studentA1.id, fullName: 'Ewa Nowak', email })
      ).resolves.toEqual({ error: 'This account is deactivated. Activate it first.' });

      // No link, no parent flag, no mail (the auth server dates every mail on the account).
      expect([await person(), await account(), await parentOf(fx.studentA1.id)]).toEqual(before);
    } finally {
      if (userId) await fx.service.auth.admin.deleteUser(userId);
      await fx.service.from('profiles').delete().eq('invite_email', email);
    }
  });

  it('teacher A removes the parent link of their own student — the refusals are not blanket', async () => {
    await actAs(fx.teacherA);
    await expect(unlinkParent({ studentId: fx.studentA1.id })).resolves.toEqual({
      ok: true,
      invited: false,
    });
    expect(await parentOf(fx.studentA1.id)).toBeNull();
  });

  it('after the collaboration ends, teacher A is refused too', async () => {
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { parent_id: parentId });
    const { error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at: new Date().toISOString() })
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentA1.id)
      .is('ended_at', null);
    expect(error).toBeNull();

    await actAs(fx.teacherA);
    await expect(unlinkParent({ studentId: fx.studentA1.id })).resolves.toEqual(NOT_YOURS);
    expect(await parentOf(fx.studentA1.id)).toBe(parentId);
  });
});
