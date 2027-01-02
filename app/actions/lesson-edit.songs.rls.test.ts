/**
 * A lesson's songs through the form actions on the real database: a write the
 * database refuses (a song that does not exist) reaches the caller.
 *
 * @see app/api/lessons/lesson-songs.ts
 */
import '@/tests/helpers/no-log-persist';

import { randomUUID } from 'node:crypto';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { createLessonAction, updateLessonAction } from './lesson-edit';

describeIfRls('lesson songs through the form actions', () => {
  let fx: TwoTeacherFixture;
  let song: string;

  const songIdsOf = async (lessonId: string) => {
    const { data, error } = await fx.service
      .from('lesson_songs')
      .select('song_id')
      .eq('lesson_id', lessonId);
    if (error) throw new Error(error.message);
    return data.map((row) => row.song_id);
  };
  /** The lessons teacher A has with student A1 at that time. */
  const lessonIdsAt = async (scheduledAt: string) => {
    const { data, error } = await fx.service
      .from('lessons')
      .select('id')
      .eq('teacher_id', fx.teacherA.id)
      .eq('student_id', fx.studentA1.id)
      .eq('scheduled_at', scheduledAt);
    if (error) throw new Error(error.message);
    return data.map((row) => row.id);
  };
  const values = (songIds: string[]) => ({
    studentId: fx.studentA1.id,
    scheduledAt: '2030-05-10T15:00:00.000Z',
    songIds,
  });

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    song = await fx.seedSong('lesson-songs');
  }, 60_000);

  afterAll(async () => fx?.cleanup());

  it('creates the lesson once and warns when its songs cannot be saved', async () => {
    await actAs(fx.teacherA);
    const scheduledAt = '2030-05-11T15:00:00.000Z'; // no other lesson here has this time

    const result = await createLessonAction({ ...values([randomUUID()]), scheduledAt });

    expect(result).toEqual({ lessonId: expect.any(String), warnings: ['songs_not_saved'] });
    if (!('lessonId' in result)) throw new Error(result.error);
    await expect(lessonIdsAt(scheduledAt)).resolves.toEqual([result.lessonId]);
    await expect(songIdsOf(result.lessonId)).resolves.toEqual([]);
  });

  it('keeps the lesson’s songs and says so when the new ones cannot be saved', async () => {
    await actAs(fx.teacherA);
    const created = await createLessonAction(values([song]));
    if (!('lessonId' in created)) throw new Error(created.error);

    const result = await updateLessonAction(created.lessonId, values([randomUUID()]));

    expect(result).toEqual({ error: 'Could not save the songs of the lesson' });
    await expect(songIdsOf(created.lessonId)).resolves.toEqual([song]);
  });
});
