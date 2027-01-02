/** Which students, songs and lesson the lesson form gets, on the real database. */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  describeIfRls,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withOnlyRows } from '@/lib/testing/rls/only-rows';
import { getLessonForEdit, getSongOptions, getStudentOptions } from './lesson-form-data';

const SONG = { author: 'RLS author', level: 'beginner', category: 'song' };

describeIfRls('lesson form data on the real database', () => {
  let fx: TwoTeacherFixture;
  let admin: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let second: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let former: Awaited<ReturnType<typeof createRlsUser>> | undefined;
  let songId = '';
  let exerciseId = '';
  let deletedSongId = '';

  const seedSong = async (label: string, fields: Record<string, unknown>) => {
    const id = await fx.seedSong(label);
    await updateRow(fx.service, 'songs', id, fields);
    return id;
  };
  /** Teacher A's, ended at its own start: this machine's clock can be behind the database's. */
  const endCollaboration = async (studentId: string) => {
    const { data: link, error } = await fx.service
      .from('teacher_student_links')
      .select('id, created_at')
      .match({ teacher_id: fx.teacherA.id, student_id: studentId })
      .single();
    if (error) throw new Error(`no collaboration to end: ${error.message}`);
    await updateRow(fx.service, 'teacher_student_links', link.id, { ended_at: link.created_at });
  };
  /** Student A1 as the picker shows them. */
  const optionOfA1 = () => ({
    id: fx.studentA1.id,
    name: 'Aab second',
    email: fx.studentA1.email,
    color: '#c08a3e',
    level: 'novice',
    slot: { day: 2, time: expect.stringMatching(/^17:30/), minutes: 45 },
  });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', 'form-data');
    former = await createRlsUser(fx.service, 'student', 'form-data-former');
    second = await createRlsUser(fx.service, 'student', 'form-data');
    // A lesson with teacher A starts the collaboration; the former student's has ended.
    // So a list taken from lessons, past or coming, would offer them again.
    for (const [student, scheduled_at] of [
      [second, '2031-01-01T10:00:00Z'],
      [former, '2026-01-01T10:00:00Z'],
      [former, '2031-01-01T10:00:00Z'],
    ] as const) {
      await seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: student.id,
        scheduled_at,
      });
    }
    await endCollaboration(former.id);
    // So that an unsorted list shows: the first name goes to the account made last, written last.
    await updateRow(fx.service, 'profiles', fx.studentB1.id, { full_name: 'Aac third' });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      full_name: 'Aab second',
      avatar_color: '#c08a3e',
      skill_level: 'novice',
      lesson_day_of_week: 2,
      lesson_time_local: '17:30',
      lesson_duration_minutes: 45,
    });
    await updateRow(fx.service, 'profiles', second.id, { full_name: 'Aaa first' });
    // The title that comes last is made first.
    exerciseId = await seedSong('b', { key: 'Em', category: 'exercise' });
    songId = await seedSong('a', { ...SONG, key: 'G' });
    deletedSongId = await seedSong('c', { deleted_at: new Date().toISOString() });
    await updateRow(fx.service, 'lessons', fx.lessonA.id, {
      title: 'Form lesson',
      notes: 'Form notes',
      scheduled_at: '2031-02-03T10:00:00+00:00',
      duration_minutes: 45,
      format: 'video',
    });
    for (const song_id of [songId, exerciseId]) {
      await seedRow(fx.service, 'lesson_songs', { lesson_id: fx.lessonA.id, song_id });
    }
  }, 60_000);

  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [admin, second, former]);
  });

  describe('getStudentOptions', () => {
    it('offers a teacher only the students they teach, by name, with the pill and the slot', async () => {
      await actAs(fx.teacherA);
      const options = await getStudentOptions(fx.teacherA.id, false);
      expect(options.map((option) => option.id)).toEqual([second?.id, fx.studentA1.id]);
      expect(options[1]).toEqual(optionOfA1());
      await actAs(fx.teacherB);
      const ofB = await getStudentOptions(fx.teacherB.id, false);
      expect(ofB.map((option) => option.id)).toEqual([fx.studentB1.id]);
    });

    it('does not offer a teacher a student they no longer teach', async () => {
      const id = former?.id ?? '';
      // Their profile stays readable for the names on old lessons, so only the list leaves them out.
      const { data } = await fx.teacherA.client.from('profiles').select('id').eq('id', id);
      expect(data).toEqual([{ id }]);
      await actAs(fx.teacherA);
      const options = await getStudentOptions(fx.teacherA.id, false);
      expect(options.map((option) => option.id)).not.toContain(id);
    });

    it("gives teacher B nothing when asked with teacher A's id", async () => {
      await actAs(fx.teacherB);
      expect(await getStudentOptions(fx.teacherA.id, false)).toEqual([]);
    });

    it("offers an admin every teacher's students by name, with the pill and the slot, and no teachers", async () => {
      if (!admin) throw new Error('no admin');
      await actAs(admin);
      const { id } = admin;
      const students = [second?.id ?? '', fx.studentA1.id, fx.studentB1.id];
      const options = await withOnlyRows('profiles', [...students, fx.teacherA.id], () =>
        getStudentOptions(id, true)
      );
      expect(options.map((option) => option.id)).toEqual(students);
      expect(options[1]).toEqual(optionOfA1());
    });
  });

  // As an admin: RLS alone already hides deleted songs from a teacher.
  it('getSongOptions offers the songs that are not deleted, by title', async () => {
    if (!admin) throw new Error('no admin');
    await actAs(admin);
    const songs = await withOnlyRows('songs', [exerciseId, songId, deletedSongId], getSongOptions);
    expect(songs).toEqual([
      { id: songId, title: rlsSongTitle('a'), ...SONG, musicalKey: 'G' },
      expect.objectContaining({ id: exerciseId, musicalKey: 'Em', category: 'exercise' }),
    ]);
  });

  describe('getLessonForEdit', () => {
    it("loads the teacher's own lesson with all its songs", async () => {
      await actAs(fx.teacherA);
      const lesson = await getLessonForEdit(fx.lessonA.id);
      expect({ ...lesson, songIds: lesson?.songIds.sort() }).toEqual({
        id: fx.lessonA.id,
        studentId: fx.studentA1.id,
        teacherId: fx.teacherA.id,
        title: 'Form lesson',
        notes: 'Form notes',
        scheduledAt: '2031-02-03T10:00:00+00:00',
        status: 'SCHEDULED',
        durationMinutes: 45,
        format: 'video',
        songIds: [songId, exerciseId].sort(),
      });
    });

    it("gives null for another teacher's lesson and for a deleted one", async () => {
      await actAs(fx.teacherB);
      expect(await getLessonForEdit(fx.lessonA.id)).toBeNull();
      expect((await getLessonForEdit(fx.lessonB.id))?.id).toBe(fx.lessonB.id);
      await updateRow(fx.service, 'lessons', fx.lessonB.id, {
        deleted_at: new Date().toISOString(),
      });
      expect(await getLessonForEdit(fx.lessonB.id)).toBeNull();
    });
  });
});
