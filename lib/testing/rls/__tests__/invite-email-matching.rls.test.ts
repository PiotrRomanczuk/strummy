/**
 * Invite addresses in any letter case (OpenProject 1491, 1492; migration
 * 20261203131000).
 *
 * 1491: a teacher typed `Jan.Kowalski@…`, GoTrue stored `jan.kowalski@…`, and
 * the signup claim compared them with `=` — the student got an empty profile,
 * the teacher's lessons stayed on the shadow.
 * 1492: the lesson form matched only `profiles.email`, so a student invited
 * through `invite_email` got a second, duplicate shadow.
 *
 * Real trigger, real auth signup, real server action on the dev stack.
 */
import {
  actAs,
  describeIfRls,
  rlsUserMetadata,
  RLS_EMAIL_DOMAIN,
  RLS_TEST_PASSWORD,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '../index';
import { createLessonAction } from '@/app/actions/lesson-edit';

describeIfRls('invite_email matching in any letter case', () => {
  let fx: TwoTeacherFixture;
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const shadowIds: string[] = [];
  const authUserIds: string[] = [];
  const lessonIds: string[] = [];

  /** A teacher-made shadow student invited under `inviteEmail`, as typed. */
  const seedShadow = async (inviteEmail: string) => {
    const { data, error } = await fx.service
      .from('profiles')
      .insert({
        full_name: `RLS invite ${tag}`,
        invite_email: inviteEmail,
        is_shadow: true,
        is_student: true,
      })
      .select('id, invite_email')
      .single();
    if (error || !data) throw new Error(`seed shadow failed: ${error?.message}`);
    shadowIds.push(data.id);
    // Teacher-made: the teacher who added the student teaches them (an unlinked one is admin-assigned).
    const link = await fx.service.rpc('ensure_teacher_student_link', {
      p_teacher_id: fx.teacherA.id,
      p_student_id: data.id,
      p_source: 'created',
    });
    if (link.error) throw new Error(`link shadow failed: ${link.error.message}`);
    return data as { id: string; invite_email: string };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
  }, 60_000);

  afterAll(async () => {
    if (lessonIds.length) await fx?.service.from('lessons').delete().in('id', lessonIds);
    for (const userId of authUserIds) await fx?.service.auth.admin.deleteUser(userId);
    if (shadowIds.length) await fx?.service.from('profiles').delete().in('id', shadowIds);
    await fx?.cleanup();
  });

  it('stores an invite address trimmed and lower-cased, whoever writes it', async () => {
    const shadow = await seedShadow(`  RLS-Invite-Store-${tag}@GuitarCRM.Local `);
    expect(shadow.invite_email).toBe(`rls-invite-store-${tag}@${RLS_EMAIL_DOMAIN}`);
  });

  it('lets the invited student claim the shadow when the teacher typed capitals', async () => {
    const shadow = await seedShadow(`RLS-Claim-${tag}@GuitarCRM.local`);

    const { data, error } = await fx.service.auth.admin.createUser({
      email: `rls-claim-${tag}@${RLS_EMAIL_DOMAIN}`,
      password: RLS_TEST_PASSWORD,
      email_confirm: true,
      user_metadata: rlsUserMetadata(),
    });
    if (error || !data.user) throw new Error(`signup failed: ${error?.message}`);
    authUserIds.push(data.user.id);

    const { data: claimed } = await fx.service
      .from('profiles')
      .select('id, user_id, is_shadow, invite_email, is_student')
      .eq('user_id', data.user.id);
    expect(claimed).toEqual([
      {
        id: shadow.id,
        user_id: data.user.id,
        is_shadow: false,
        invite_email: null,
        is_student: true,
      },
    ]);
  });

  it('puts a lesson typed with an invited address on that student, without a duplicate', async () => {
    const shadow = await seedShadow(`rls-lessonform-${tag}@${RLS_EMAIL_DOMAIN}`);

    await actAs(fx.teacherA);
    const result = await createLessonAction({
      studentEmail: ` RLS-LessonForm-${tag}@GuitarCRM.local`,
      scheduledAt: '2030-05-10T15:00:00.000Z',
    });
    if (!('lessonId' in result)) throw new Error(result.error);
    lessonIds.push(result.lessonId);

    const { data: lesson } = await fx.service
      .from('lessons')
      .select('student_id')
      .eq('id', result.lessonId)
      .single();
    expect(lesson?.student_id).toBe(shadow.id);
    const { count } = await fx.service
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('email', `rls-lessonform-${tag}@${RLS_EMAIL_DOMAIN}`);
    expect(count).toBe(0);
  });

  it('refuses an address that belongs to a teacher instead of creating a student', async () => {
    await actAs(fx.teacherA);
    const result = await createLessonAction({
      studentEmail: fx.teacherB.email.toUpperCase(),
      scheduledAt: '2030-05-11T15:00:00.000Z',
    });
    expect(result).toMatchObject({ error: expect.stringContaining('not a student') });
    const { count } = await fx.service
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('email', fx.teacherB.email);
    expect(count).toBe(1);
  });
});
