/**
 * The teacher's "Goals / notes" on the student card (#3744), read under real
 * sessions on the dev stack: staff see it, the student does not (RLS, #1096),
 * a teacher who does not teach the student does not (OpenProject 1477), and a
 * blank note reads as none.
 *
 * One note per student (student_private_notes is keyed by profile_id): a
 * student two teachers teach has one note, and both teachers read it.
 */
import '@/tests/helpers/no-log-persist';

import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { getStudentPrivateNote } from './student-private-note-queries';

jest.mock('server-only', () => ({}));

describeIfRls('getStudentPrivateNote', () => {
  let fx: TwoTeacherFixture;

  const writeNote = async (profileId: string, notes: string) => {
    const { error } = await fx.service
      .from('student_private_notes')
      .upsert({ profile_id: profileId, notes }, { onConflict: 'profile_id' });
    if (error) throw new Error(`seed note failed: ${error.message}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  const linkIds: string[] = [];

  afterAll(async () => {
    if (fx) {
      if (linkIds.length > 0) {
        await fx.service.from('teacher_student_links').delete().in('id', linkIds);
      }
      await fx.service.from('student_private_notes').delete().eq('profile_id', fx.studentA1.id);
    }
    await fx?.cleanup();
  });

  it("the student's teacher reads the note, trimmed; the student does not", async () => {
    await writeNote(fx.studentA1.id, '  Wants to play Wonderwall by summer  ');

    await actAs(fx.teacherA);
    await expect(getStudentPrivateNote(fx.studentA1.id)).resolves.toBe(
      'Wants to play Wonderwall by summer'
    );

    await actAs(fx.studentA1);
    await expect(getStudentPrivateNote(fx.studentA1.id)).resolves.toBeNull();
  });

  it('a blank note or no note reads as none', async () => {
    await writeNote(fx.studentA1.id, '   ');
    await actAs(fx.teacherA);
    await expect(getStudentPrivateNote(fx.studentA1.id)).resolves.toBeNull();
    await expect(getStudentPrivateNote(fx.studentB1.id)).resolves.toBeNull();
  });

  it("teacher B, who does not teach the student, reads no note of teacher A's student", async () => {
    await writeNote(fx.studentA1.id, 'Only for teacher A');
    await actAs(fx.teacherB);
    await expect(getStudentPrivateNote(fx.studentA1.id)).resolves.toBeNull();
  });

  it('a student two teachers teach has one note, and both read it', async () => {
    await writeNote(fx.studentA1.id, 'Shared goals');
    const { data, error } = await fx.service
      .from('teacher_student_links')
      .insert({ teacher_id: fx.teacherB.id, student_id: fx.studentA1.id, source: 'manual' })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed link failed: ${error?.message}`);
    linkIds.push(data.id);

    for (const teacher of [fx.teacherA, fx.teacherB]) {
      await actAs(teacher);
      await expect(getStudentPrivateNote(fx.studentA1.id)).resolves.toBe('Shared goals');
    }
  });
});
