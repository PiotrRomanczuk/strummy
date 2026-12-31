/**
 * The fields that price a sale or take a paid lesson belong to the admin
 * (migration 20261230163000). Every write here goes straight to the database,
 * past the app's own checks.
 */
import { updateLessonAction } from '@/app/actions/lesson-edit';
import { updateLessonHandler } from '@/app/api/lessons/handlers/update';
import { COUNTED_ABSENCE_ADMIN_ONLY } from '@/lib/access/billing-access';

import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  rlsRunId,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

const TAG = `rls-billing-fields-${rlsRunId()}`;
const RATE_REFUSED = {
  code: '42501',
  message: 'billing: only an admin can change the lesson rate',
};
const COUNT_REFUSED = {
  code: '42501',
  message: 'billing: only an admin can count a missed lesson',
};

describeIfRls('billing fields: only the admin', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  const rate = async () => {
    const { data, error } = await fx.service
      .from('profiles')
      .select('lesson_rate, billing_cycle')
      .eq('id', fx.studentA1.id)
      .single();
    if (error) throw new Error(error.message);
    return data;
  };
  const lesson = async () => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('status, absence_billable')
      .eq('id', fx.lessonA.id)
      .single();
    if (error) throw new Error(error.message);
    return data;
  };
  const edit = (who: SeededUser, changes: Record<string, string | number | null>) =>
    who.client.rpc('teacher_update_student', {
      p_student_id: fx.studentA1.id,
      p_changes: changes,
    });
  const patch = (who: SeededUser, values: Record<string, unknown>) =>
    who.client.from('lessons').update(values).eq('id', fx.lessonA.id).select('id');

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', TAG);
  }, 60_000);

  afterAll(async () => {
    try {
      if (admin) {
        const { error } = await fx.service.auth.admin.deleteUser(admin.userId);
        if (error) throw new Error(error.message);
      }
    } finally {
      await fx?.cleanup();
    }
  });

  describe('the lesson rate and its cycle', () => {
    const STORED = { lesson_rate: 120, billing_cycle: 'per_lesson' };
    beforeEach(() => updateRow(fx.service, 'profiles', fx.studentA1.id, STORED));

    it.each([
      { lesson_rate: 1 },
      { lesson_rate: null },
      { billing_cycle: 'monthly' },
      { full_name: 'RLS Smuggled', lesson_rate: 1 },
    ])("the student's own teacher cannot write %j", async (changes) => {
      expect((await edit(fx.teacherA, changes)).error).toMatchObject(RATE_REFUSED);
      expect(await rate()).toEqual(STORED);
    });

    it('the teacher still edits the rest, also when the form sends the rate back unchanged', async () => {
      expect((await edit(fx.teacherA, { instrument: 'Bass' })).error).toBeNull();
      expect((await edit(fx.teacherA, { instrument: 'Ukulele', ...STORED })).error).toBeNull();
      expect(await rate()).toEqual(STORED);
    });

    it('a teacher cannot add a student with a rate, only without one', async () => {
      const id = crypto.randomUUID();
      const add = (values: Record<string, unknown>) =>
        fx.teacherA.client.from('profiles').insert({
          id,
          full_name: `RLS ${TAG}`,
          email: `${TAG}@example.test`,
          is_student: true,
          is_shadow: true,
          is_development: true,
          ...values,
        });
      try {
        expect((await add({ lesson_rate: 1 })).error).toMatchObject(RATE_REFUSED);
        expect((await add({ billing_cycle: 'monthly' })).error).toMatchObject(RATE_REFUSED);
        expect((await add({})).error).toBeNull();
      } finally {
        const { error } = await fx.service.from('profiles').delete().eq('id', id);
        expect(error).toBeNull();
      }
    });

    it('the student cannot change their own rate', async () => {
      const { error } = await fx.studentA1.client
        .from('profiles')
        .update({ lesson_rate: 1 })
        .eq('id', fx.studentA1.id);
      expect(error?.code).toBe('42501');
      expect(await rate()).toEqual(STORED);
    });

    it('the admin changes it, through the RPC and directly', async () => {
      expect((await edit(admin, { lesson_rate: 90 })).error).toBeNull();
      expect((await rate()).lesson_rate).toBe(90);
      const direct = await admin.client
        .from('profiles')
        .update({ lesson_rate: 95, billing_cycle: 'monthly' })
        .eq('id', fx.studentA1.id);
      expect(direct.error).toBeNull();
      expect(await rate()).toEqual({ lesson_rate: 95, billing_cycle: 'monthly' });
    });
  });

  describe('counting a missed lesson', () => {
    const put = (values: Record<string, unknown>) =>
      updateRow(fx.service, 'lessons', fx.lessonA.id, values);
    const COUNTED = { status: 'CANCELLED', absence_billable: true };
    const FREE = { status: 'CANCELLED', absence_billable: false };

    it("the lesson's own teacher cannot count it", async () => {
      await put(FREE);
      expect((await patch(fx.teacherA, { absence_billable: true })).error).toMatchObject(
        COUNT_REFUSED
      );
      await put({ status: 'SCHEDULED' });
      expect((await patch(fx.teacherA, COUNTED)).error).toMatchObject(COUNT_REFUSED);
      expect(await lesson()).toEqual({ status: 'SCHEDULED', absence_billable: false });
    });

    it.each([{ absence_billable: false }, { status: 'COMPLETED' }, { status: 'SCHEDULED' }])(
      'nor take back what the admin counted with %j',
      async (values) => {
        await put(COUNTED);
        expect((await patch(fx.teacherA, values)).error).toMatchObject(COUNT_REFUSED);
        expect(await lesson()).toEqual(COUNTED);
      }
    );

    it('the teacher still cancels, confirms and edits a counted lesson', async () => {
      await put({ status: 'SCHEDULED', absence_billable: false });
      expect((await patch(fx.teacherA, FREE)).error).toBeNull();
      expect((await patch(fx.teacherA, { status: 'COMPLETED' })).error).toBeNull();
      await put(COUNTED);
      const saved = await patch(fx.teacherA, { status: 'CANCELLED', notes: 'RLS note' });
      expect(saved.error).toBeNull();
      expect(saved.data).toHaveLength(1);
      expect(await lesson()).toEqual(COUNTED);
    });

    it('the lesson form and the lessons API tell the teacher why', async () => {
      await put(COUNTED);
      await updateRow(fx.service, 'profiles', fx.teacherA.id, { is_development: false });
      await actAs(fx.teacherA);
      const scheduledAt = '2026-11-20T10:00:00.000Z';
      await expect(
        updateLessonAction(fx.lessonA.id, { scheduledAt, status: 'COMPLETED' })
      ).resolves.toEqual({ error: COUNTED_ABSENCE_ADMIN_ONLY });
      const { data: profile } = await fx.service
        .from('profiles')
        .select('id, is_admin, is_teacher, is_student')
        .eq('id', fx.teacherA.id)
        .single();
      const { is_admin: isAdmin, is_teacher: isTeacher, is_student: isStudent } = profile!;
      await expect(
        updateLessonHandler(
          fx.teacherA.client,
          { id: fx.teacherA.userId },
          { profileId: profile!.id, isAdmin, isTeacher, isStudent },
          fx.lessonA.id,
          { status: 'COMPLETED' }
        )
      ).resolves.toEqual({ error: COUNTED_ABSENCE_ADMIN_ONLY, status: 403 });
      expect(await lesson()).toEqual(COUNTED);
    });

    it('a teacher cannot add a lesson that is already counted', async () => {
      const { error } = await fx.teacherA.client.from('lessons').insert({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: `RLS ${TAG}`,
        scheduled_at: '2026-11-20T10:00:00Z',
        ...COUNTED,
      });
      expect(error).toMatchObject(COUNT_REFUSED);
    });

    it('the admin counts it and takes it back, also by a change of status', async () => {
      await put({ status: 'SCHEDULED', absence_billable: false });
      expect((await patch(admin, COUNTED)).error).toBeNull();
      expect(await lesson()).toEqual(COUNTED);
      expect((await patch(admin, { status: 'COMPLETED' })).error).toBeNull();
      expect(await lesson()).toEqual({ status: 'COMPLETED', absence_billable: false });
    });

    it('server code adds a counted lesson', async () => {
      const id = await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: `RLS ${TAG}`,
        scheduled_at: '2026-11-21T10:00:00Z',
        ...COUNTED,
      });
      const { error } = await fx.service.from('lessons').delete().eq('id', id);
      expect(error).toBeNull();
    });
  });
});
