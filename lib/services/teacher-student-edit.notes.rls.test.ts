/**
 * The teacher's "Goals / notes" save on the real dev stack (#1096, #1178,
 * OpenProject 1477): `updateOwnStudent` sends the note as `notes` to
 * teacher_update_student, the profiles_move_private_notes trigger moves it into
 * the staff-only student_private_notes, and the profile row keeps none.
 *
 * Teacher A teaches A1; teacher B does not, until the last test links B to A1.
 * Every row read back with the service role, so a "saved" answer that wrote
 * nothing cannot pass.
 */
import { describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { updateOwnStudent } from './teacher-student-edit';

describeIfRls('teacher note save (updateOwnStudent → student_private_notes)', () => {
  let fx: TwoTeacherFixture;
  const linkIds: string[] = [];

  const storedNote = async (profileId: string) => {
    const { data, error } = await fx.service
      .from('student_private_notes')
      .select('notes')
      .eq('profile_id', profileId);
    if (error) throw new Error(error.message);
    return data;
  };
  const profileNotes = async (profileId: string) => {
    const { data, error } = await fx.service
      .from('profiles')
      .select('notes')
      .eq('id', profileId)
      .single();
    if (error) throw new Error(error.message);
    return data.notes;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    if (linkIds.length > 0) {
      await fx.service.from('teacher_student_links').delete().in('id', linkIds);
    }
    // The note goes with the student's profile; cleanup() deletes the accounts.
    await fx.cleanup();
  });

  it("the student's teacher saves the goals: the note lands in student_private_notes, not on the profile", async () => {
    await expect(
      updateOwnStudent(fx.teacherA.client, fx.studentA1.id, { goals: 'Learn the F barre chord' })
    ).resolves.toEqual({ error: null, isForbidden: false });

    expect(await storedNote(fx.studentA1.id)).toEqual([{ notes: 'Learn the F barre chord' }]);
    expect(await profileNotes(fx.studentA1.id)).toBeNull();
  });

  it('teacher B, who does not teach the student, is refused and the note stays', async () => {
    const refused = await updateOwnStudent(fx.teacherB.client, fx.studentA1.id, {
      goals: 'Overwritten by teacher B',
    });
    expect(refused.isForbidden).toBe(true);

    // A direct profile update by teacher B is no way round it either.
    await fx.teacherB.client
      .from('profiles')
      .update({ notes: 'Overwritten directly' })
      .eq('id', fx.studentA1.id);

    expect(await storedNote(fx.studentA1.id)).toEqual([{ notes: 'Learn the F barre chord' }]);
  });

  it("a student two teachers teach has one note: either teacher's save replaces it", async () => {
    const { data, error } = await fx.service
      .from('teacher_student_links')
      .insert({ teacher_id: fx.teacherB.id, student_id: fx.studentA1.id, source: 'manual' })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed link failed: ${error?.message}`);
    linkIds.push(data.id);

    await expect(
      updateOwnStudent(fx.teacherB.client, fx.studentA1.id, { goals: 'Teacher B goals' })
    ).resolves.toEqual({ error: null, isForbidden: false });
    expect(await storedNote(fx.studentA1.id)).toEqual([{ notes: 'Teacher B goals' }]);

    await expect(
      updateOwnStudent(fx.teacherA.client, fx.studentA1.id, { goals: 'Teacher A goals' })
    ).resolves.toEqual({ error: null, isForbidden: false });
    expect(await storedNote(fx.studentA1.id)).toEqual([{ notes: 'Teacher A goals' }]);
  });
});
