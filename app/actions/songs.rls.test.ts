/**
 * Songs in a lesson on the real database (contact point with the lessons
 * module): a teacher sets a song's status and assigns a song only in their own
 * lesson, an admin in any. Every refusal is checked by reading the row back.
 * A teacher who has nothing to do with the lesson is stopped by the database
 * policies, which hide the row; a teacher who takes the lesson as its student
 * sees the row, and there the action's own check refuses. Each stage of a
 * song and its history: lib/testing/rls/song-progress-history.rls.test.ts.
 *
 * `quickAssignSongToLesson` is not called by any screen yet.
 *
 * @see app/actions/songs.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  createRlsUser,
  describeIfRls,
  revalidatedPaths,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { cleanUpAll } from '@/lib/testing/rls/clean-up';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { quickAssignSongToLesson, updateLessonSongStatus } from './songs';

describeIfRls('songs in a lesson — own lessons only', () => {
  let fx: TwoTeacherFixture;
  let song: string;
  let otherSong: string;
  let lessonSongId: string;
  let demoTeacher: Awaited<ReturnType<typeof createRlsUser>>;
  let admin: Awaited<ReturnType<typeof createRlsUser>>;
  const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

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
    demoTeacher = await createRlsUser(fx.service, 'teacher', 'lesson-song-demo');
    admin = await createRlsUser(fx.service, 'admin', 'lesson-song', { is_development: false });
  }, 60_000);

  beforeEach(() => {
    revalidatedPaths.length = 0;
  });

  afterAll(async () => {
    if (fx) await cleanUpAll(fx, [demoTeacher, admin]);
  }, 60_000);

  it("another teacher cannot set the status or assign a song in teacher A's lesson", async () => {
    await actAs(fx.teacherB);

    await expect(updateLessonSongStatus(lessonSongId, 'mastered')).rejects.toThrow(
      'Lesson not found'
    );
    expect(await quickAssignSongToLesson(otherSong, fx.lessonA.id)).toEqual({
      success: false,
      error: 'Lesson not found or access denied',
    });

    expect(await linksInLessonA()).toEqual([{ song_id: song, status: 'to_learn' }]);
  });

  it('a teacher who takes the lesson as its student is told that the status is not saved', async () => {
    const lesson_id = await seedRow(fx.service, 'lessons', {
      teacher_id: fx.teacherA.id,
      student_id: fx.teacherB.id,
      title: 'RLS lesson for a teacher',
      scheduled_at: '2026-01-15T10:00:00Z',
    });
    const id = await seedRow(fx.service, 'lesson_songs', {
      lesson_id,
      song_id: song,
      status: 'to_learn',
    });
    await actAs(fx.teacherB);

    await expect(updateLessonSongStatus(id, 'mastered')).rejects.toThrow('Lesson not found');

    const { data } = await fx.service.from('lesson_songs').select('status').eq('id', id);
    expect(data).toEqual([{ status: 'to_learn' }]);
  });

  it('a student changes nothing in their own lesson', async () => {
    await actAs(fx.studentA1);

    await expect(updateLessonSongStatus(lessonSongId, 'mastered')).rejects.toThrow('Unauthorized');
    expect(await quickAssignSongToLesson(otherSong, fx.lessonA.id)).toEqual({
      success: false,
      error: 'Unauthorized',
    });

    expect(await linksInLessonA()).toEqual([{ song_id: song, status: 'to_learn' }]);
  });

  it('a demo account changes nothing', async () => {
    await actAs(demoTeacher);

    await expect(updateLessonSongStatus(lessonSongId, 'mastered')).rejects.toThrow(
      TEST_ACCOUNT_MUTATION_ERROR
    );
    await expect(quickAssignSongToLesson(otherSong, fx.lessonA.id)).rejects.toThrow(
      TEST_ACCOUNT_MUTATION_ERROR
    );

    expect(await linksInLessonA()).toEqual([{ song_id: song, status: 'to_learn' }]);
  });

  it('a stage that does not exist, a row that does not exist and a failed save are reported', async () => {
    await actAs(fx.teacherA);

    await expect(updateLessonSongStatus(lessonSongId, 'completed')).rejects.toThrow(
      'Invalid song status: completed'
    );
    expect(await quickAssignSongToLesson(otherSong, fx.lessonA.id, 'nonsense')).toEqual({
      success: false,
      error: expect.stringContaining('Invalid status: nonsense'),
    });
    await expect(updateLessonSongStatus(UNKNOWN_ID, 'started')).rejects.toThrow('Lesson not found');
    expect(await quickAssignSongToLesson(otherSong, UNKNOWN_ID)).toEqual({
      success: false,
      error: 'Lesson not found or access denied',
    });
    await expect(
      withFailingRequest({ method: 'PATCH', table: 'lesson_songs' }, () =>
        updateLessonSongStatus(lessonSongId, 'mastered')
      )
    ).rejects.toThrow('Failed to update status');
    // No such song: the foreign key refuses the row.
    expect(await quickAssignSongToLesson(UNKNOWN_ID, fx.lessonA.id)).toEqual({
      success: false,
      error: 'Failed to assign song',
    });
    expect(revalidatedPaths).toEqual([]);

    expect(await linksInLessonA()).toEqual([{ song_id: song, status: 'to_learn' }]);
  });

  it('the lesson owner sets the status and assigns a second song', async () => {
    await actAs(fx.teacherA);

    // Any stage, also a step back; 'started' stays.
    for (const status of ['mastered', 'with_author', 'remembered', 'to_learn', 'started']) {
      await updateLessonSongStatus(lessonSongId, status);
      expect(await linksInLessonA()).toEqual([{ song_id: song, status }]);
    }
    expect(await quickAssignSongToLesson(otherSong, fx.lessonA.id)).toMatchObject({
      success: true,
      isUpdate: false,
    });

    expect(await linksInLessonA()).toEqual([
      { song_id: song, status: 'started' },
      { song_id: otherSong, status: 'to_learn' },
    ]);
    expect(revalidatedPaths).toEqual([`/dashboard/lessons/${fx.lessonA.id}`, '/dashboard/songs']);
  });

  it('assigning a song the lesson already has changes its stage and adds no second row', async () => {
    const lessonSongs = async () =>
      (await linksInLessonA()).filter((link) => link.song_id === otherSong);
    await actAs(fx.teacherA);
    await quickAssignSongToLesson(otherSong, fx.lessonA.id, 'started');

    expect(await quickAssignSongToLesson(otherSong, fx.lessonA.id, 'mastered')).toEqual({
      success: true,
      isUpdate: true,
    });

    expect(await lessonSongs()).toEqual([{ song_id: otherSong, status: 'mastered' }]);
  });

  it("an admin sets the status and assigns a song in teacher A's lesson", async () => {
    const third = await fx.seedSong('lesson-song-admin');
    await actAs(admin);

    await updateLessonSongStatus(lessonSongId, 'remembered');
    expect(await quickAssignSongToLesson(third, fx.lessonA.id, 'started')).toEqual({
      success: true,
      isUpdate: false,
    });

    const links = await linksInLessonA();
    expect(links).toContainEqual({ song_id: song, status: 'remembered' });
    expect(links).toContainEqual({ song_id: third, status: 'started' });
  });
});
