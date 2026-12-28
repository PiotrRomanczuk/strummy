/**
 * Which teacher reads a student's progress marks (`student_song_progress_select`):
 * the one who works with the student now. The same question decides who may add
 * a mark, so what a teacher marks is what they see after a reload.
 *
 * Student, parent and admin access: student-song-progress*.rls.test.ts.
 */
import '@/tests/helpers/no-log-persist';

import { markSongPartTempo } from '@/app/actions/song-part-progress';
import { getSongProgressMarks } from '@/lib/services/song-part-progress';
import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type SeededUser,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';

describeIfRls('progress marks: read by the teachers a student has now', () => {
  let fx: TwoTeacherFixture;
  let songId = '';
  /** Teacher A's student who has no lesson yet. */
  let novice = '';

  const marksSeenBy = async (reader: SeededUser, studentId: string) => {
    await actAs(reader);
    return (await getSongProgressMarks(studentId, songId)).map((mark) => mark.tempoPercent);
  };
  const setEnded = async (teacherId: string, studentId: string, ended_at: string | null) => {
    const { data, error } = await fx.service
      .from('teacher_student_links')
      .update({ ended_at })
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId)
      .select('id');
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    songId = await fx.seedSong('progress current students');
    novice = await seedRow(fx.service, 'profiles', {
      full_name: 'RLS progress novice',
      is_student: true,
      is_shadow: true,
    });
    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherA.id,
      student_id: novice,
      source: 'manual',
    });
  }, 60_000);

  afterAll(async () => {
    if (!fx) return;
    // The marks go with the song and the profile.
    if (novice) await fx.service.from('profiles').delete().eq('id', novice);
    await fx.cleanup();
  });

  it('a mark for a student without a lesson is there after a reload', async () => {
    await actAs(fx.teacherA);
    await expect(
      markSongPartTempo({ studentId: novice, songId, partLabel: 'A', tempoPercent: 70 })
    ).resolves.toEqual({ success: true });
    expect(await marksSeenBy(fx.teacherA, novice)).toEqual([70]);
    expect(await marksSeenBy(fx.teacherB, novice)).toEqual([]);
  });

  it('two teachers of one student read each other’s marks, for as long as both teach', async () => {
    const student = fx.studentA1.id;
    await actAs(fx.teacherA);
    await expect(
      markSongPartTempo({ studentId: student, songId, partLabel: 'A', tempoPercent: 85 })
    ).resolves.toEqual({ success: true });
    expect(await marksSeenBy(fx.teacherB, student)).toEqual([]);

    await seedRow(fx.service, 'teacher_student_links', {
      teacher_id: fx.teacherB.id,
      student_id: student,
      source: 'manual',
    });
    expect(await marksSeenBy(fx.teacherB, student)).toEqual([85]);

    // Teacher A's lesson with the student stays; the collaboration decides.
    await setEnded(fx.teacherA.id, student, new Date().toISOString());
    expect(await marksSeenBy(fx.teacherA, student)).toEqual([]);
    expect(await marksSeenBy(fx.teacherB, student)).toEqual([85]);
    await setEnded(fx.teacherA.id, student, null);
    expect(await marksSeenBy(fx.teacherA, student)).toEqual([85]);
  });

  it('the student keeps reading their marks, whoever teaches them', async () => {
    const student = fx.studentA1;
    expect(await marksSeenBy(student, student.id)).toEqual([85]);
  });
});
