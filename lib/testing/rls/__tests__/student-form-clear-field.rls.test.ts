/**
 * Clearing a field in the student edit form removes the stored value (#4054):
 * the note (student_private_notes) and the guardian / schedule columns,
 * saved as the student's teacher (teacher_update_student) and as admin (the
 * direct profiles update of PUT /api/users/[id]). Another teacher cannot clear.
 */

import {
  createSignedInRlsUser,
  createServiceClient,
  describeIfRls,
  rlsRunId,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from '../index';
import { toProfileColumns } from '@/schemas/StudentIntakeSchema';
import { updateOwnStudent } from '@/lib/services/teacher-student-edit';

const TAG = `rls-4054-${rlsRunId()}`;

const FILLED = {
  parent_name: 'Guardian',
  parent_email: 'guardian-4054@example.test',
  lesson_time_local: '16:00',
  lesson_rate: 120,
  instrument: 'Bass',
  notes: 'Private note',
};

const CLEARED_FIELDS = {
  parentName: null,
  parentEmail: null,
  lessonTimeLocal: null,
  instrument: null,
  goals: null,
};
// The rate belongs to the admin (billing-fields-admin-only.rls.test.ts).
const CLEARED_COLUMNS = toProfileColumns({ ...CLEARED_FIELDS, lessonRate: null });

describeIfRls('student edit form: clearing a field', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;

  const state = async (id: string) => {
    const [{ data: p }, { data: n }] = await Promise.all([
      fx.service
        .from('profiles')
        .select('parent_name, parent_email, lesson_time_local, lesson_rate, instrument')
        .eq('id', id)
        .single(),
      fx.service.from('student_private_notes').select('notes').eq('profile_id', id).maybeSingle(),
    ]);
    return { profile: p, note: n?.notes ?? null };
  };

  const fill = async (id: string) => {
    const { error } = await fx.service.from('profiles').update(FILLED).eq('id', id);
    expect(error).toBeNull();
    expect((await state(id)).note).toBe('Private note');
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(createServiceClient(), 'admin', TAG);
  }, 30_000);

  afterAll(async () => {
    try {
      if (admin) await fx.service.auth.admin.deleteUser(admin.userId);
    } finally {
      await fx?.cleanup();
    }
  });

  it("the student's teacher clears the note and the guardian fields", async () => {
    await fill(fx.studentA1.id);
    const res = await updateOwnStudent(fx.teacherA.client, fx.studentA1.id, CLEARED_FIELDS);
    expect(res).toEqual({ error: null, isForbidden: false });
    expect(await state(fx.studentA1.id)).toEqual({
      profile: {
        parent_name: null,
        parent_email: null,
        lesson_time_local: null,
        lesson_rate: 120,
        instrument: null,
      },
      note: null,
    });
  });

  it('an admin clears them with the profile update the API route makes', async () => {
    await fill(fx.studentB1.id);
    const { error } = await admin.client
      .from('profiles')
      .update(CLEARED_COLUMNS)
      .eq('id', fx.studentB1.id);
    expect(error).toBeNull();
    const after = await state(fx.studentB1.id);
    expect(after.note).toBeNull();
    expect(after.profile).toMatchObject({
      parent_name: null,
      parent_email: null,
      lesson_rate: null,
    });
  });

  it('a save without those keys leaves the values alone', async () => {
    await fill(fx.studentA1.id);
    const res = await updateOwnStudent(fx.teacherA.client, fx.studentA1.id, {
      full_name: 'RLS Same',
    });
    expect(res.error).toBeNull();
    const after = await state(fx.studentA1.id);
    expect(after.note).toBe('Private note');
    expect(after.profile).toMatchObject({ parent_name: 'Guardian', lesson_rate: 120 });
  });

  it("another teacher cannot clear a student's fields", async () => {
    await fill(fx.studentA1.id);
    const res = await updateOwnStudent(fx.teacherB.client, fx.studentA1.id, CLEARED_FIELDS);
    expect(res.isForbidden).toBe(true);
    const after = await state(fx.studentA1.id);
    expect(after.note).toBe('Private note');
    expect(after.profile).toMatchObject({ parent_name: 'Guardian', lesson_time_local: '16:00:00' });
  });
});
