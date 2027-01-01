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
  let songId = '';
  let exerciseId = '';
  let deletedSongId = '';

  const seedSong = async (label: string, fields: Record<string, unknown>) => {
    const id = await fx.seedSong(label);
    await updateRow(fx.service, 'songs', id, fields);
    return id;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createRlsUser(fx.service, 'admin', 'form-data');
    second = await createRlsUser(fx.service, 'student', 'form-data', {
      full_name: 'Aaa first',
    });
    await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: second.id,
      scheduled_at: '2031-01-01T10:00:00Z',
    });
    await updateRow(fx.service, 'profiles', fx.studentA1.id, {
      full_name: 'Aab second',
      avatar_color: '#c08a3e',
      skill_level: 'novice',
      lesson_day_of_week: 2,
      lesson_time_local: '17:30',
      lesson_duration_minutes: 45,
    });
    await updateRow(fx.service, 'profiles', fx.studentB1.id, { full_name: 'Aac third' });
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
    await seedRow(fx.service, 'lesson_songs', { lesson_id: fx.lessonA.id, song_id: songId });
  }, 60_000);

  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [admin, second]);
  });

  describe('getStudentOptions', () => {
    it('offers a teacher only the students they teach, by name, with the pill and the slot', async () => {
      await actAs(fx.teacherA);
      const options = await getStudentOptions(fx.teacherA.id, false);
      expect(options.map((option) => option.id)).toEqual([second?.id, fx.studentA1.id]);
      expect(options[1]).toEqual({
        id: fx.studentA1.id,
        name: 'Aab second',
        email: fx.studentA1.email,
        color: '#c08a3e',
        level: 'novice',
        slot: { day: 2, time: expect.stringMatching(/^17:30/), minutes: 45 },
      });
      await actAs(fx.teacherB);
      const ofB = await getStudentOptions(fx.teacherB.id, false);
      expect(ofB.map((option) => option.id)).toEqual([fx.studentB1.id]);
    });

    it("gives teacher B nothing when asked with teacher A's id", async () => {
      await actAs(fx.teacherB);
      expect(await getStudentOptions(fx.teacherA.id, false)).toEqual([]);
    });

    it('offers an admin the students of every teacher by name, and no teachers', async () => {
      if (!admin) throw new Error('no admin');
      await actAs(admin);
      const { id } = admin;
      const students = [second?.id ?? '', fx.studentA1.id, fx.studentB1.id];
      const options = await withOnlyRows('profiles', [...students, fx.teacherA.id], () =>
        getStudentOptions(id, true)
      );
      expect(options.map((option) => option.id)).toEqual(students);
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
    it("loads the teacher's own lesson with its songs", async () => {
      await actAs(fx.teacherA);
      const lesson = await getLessonForEdit(fx.lessonA.id);
      expect(lesson).toEqual({
        id: fx.lessonA.id,
        studentId: fx.studentA1.id,
        teacherId: fx.teacherA.id,
        title: 'Form lesson',
        notes: 'Form notes',
        scheduledAt: '2031-02-03T10:00:00+00:00',
        status: 'SCHEDULED',
        durationMinutes: 45,
        format: 'video',
        songIds: [songId],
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
