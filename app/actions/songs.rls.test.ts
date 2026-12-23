/**
 * Songs in a lesson on the real database (contact point with the lessons
 * module): a teacher sets a song's status and assigns a song only in their own
 * lesson. Every refusal is checked by reading the row back.
 *
 * @see app/actions/songs.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { quickAssignSongToLesson, updateLessonSongStatus } from './songs';

describeIfRls('songs in a lesson — own lessons only', () => {
  let fx: TwoTeacherFixture;
  let song: string;
  let otherSong: string;
  let lessonSongId: string;

  const linksInLessonA = async () => {
    const { data } = await fx.service
      .from('lesson_songs')
      .select('song_id, status')
      .eq('lesson_id', fx.lessonA.id)
      .order('created_at');
    return data ?? [];
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    song = await fx.seedSong('lesson-song');
    otherSong = await fx.seedSong('lesson-song-other');
    const { data, error } = await fx.service
      .from('lesson_songs')
      .insert({ lesson_id: fx.lessonA.id, song_id: song, status: 'to_learn' })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed lesson_songs failed: ${error?.message}`);
    lessonSongId = data.id;
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it("another teacher cannot set the status or assign a song in teacher A's lesson", async () => {
    await actAs(fx.teacherB);

    await expect(updateLessonSongStatus(lessonSongId, 'mastered')).rejects.toThrow();
    expect(await quickAssignSongToLesson(otherSong, fx.lessonA.id)).toMatchObject({
      success: false,
    });

    expect(await linksInLessonA()).toEqual([{ song_id: song, status: 'to_learn' }]);
  });

  it('a student changes nothing in their own lesson', async () => {
    await actAs(fx.studentA1);

    await expect(updateLessonSongStatus(lessonSongId, 'mastered')).rejects.toThrow();
    expect(await quickAssignSongToLesson(otherSong, fx.lessonA.id)).toMatchObject({
      success: false,
    });

    expect(await linksInLessonA()).toEqual([{ song_id: song, status: 'to_learn' }]);
  });

  it('the lesson owner sets the status and assigns a second song', async () => {
    await actAs(fx.teacherA);

    await updateLessonSongStatus(lessonSongId, 'started');
    expect(await quickAssignSongToLesson(otherSong, fx.lessonA.id)).toMatchObject({
      success: true,
      isUpdate: false,
    });

    expect(await linksInLessonA()).toEqual([
      { song_id: song, status: 'started' },
      { song_id: otherSong, status: 'to_learn' },
    ]);
  });
});
