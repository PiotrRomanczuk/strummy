/**
 * What the repertoire actions write, on the real database: adding a song,
 * moving its status, the fields a student may change, and a song put into the
 * next lesson. Refused updates and removals: repertoire.rls.test.ts.
 *
 * @see app/actions/repertoire.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  describeIfRls,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import {
  addSongToNextLessonAction,
  addSongToRepertoireAction,
  updateRepertoireEntryAction,
} from './repertoire';

describeIfRls('repertoire actions — what they write', () => {
  let fx: TwoTeacherFixture;

  /** The rows of one song; every song here is this suite's own. */
  const rowsOf = async (table: 'student_repertoire' | 'lesson_songs', songId: string) => {
    const { data, error } = await fx.service.from(table).select('*').eq('song_id', songId);
    if (error) throw new Error(`read ${table} failed: ${error.message}`);
    return data;
  };
  /** A new song in the repertoire of student A1. */
  const entry = async () => {
    const songId = await fx.seedSong('repertoire-writes');
    const row = { student_id: fx.studentA1.id, song_id: songId, assigned_by: fx.teacherA.id };
    const id = await seedRow(fx.service, 'student_repertoire', row);
    return { id, stored: async () => (await rowsOf('student_repertoire', songId))[0] };
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    for (const user of [fx.teacherA, fx.teacherB, fx.studentA1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  it('the own teacher adds a song once, with every field; another teacher and the student cannot', async () => {
    const song_id = await fx.seedSong('repertoire-add');
    const fields = {
      student_id: fx.studentA1.id,
      song_id,
      preferred_key: 'Am',
      capo_fret: 2,
      custom_strumming: 'DDUUDU',
      teacher_notes: 'Slowly',
      priority: 'high',
      due_date: '2027-03-01',
      goal_text: 'Refren',
    };

    for (const user of [fx.teacherB, fx.studentA1]) {
      await actAs(user);
      expect(await addSongToRepertoireAction(fields)).toEqual({
        error: 'Could not add the song to the repertoire',
      });
    }
    expect(await rowsOf('student_repertoire', song_id)).toEqual([]);

    await actAs(fx.teacherA);
    const added = await addSongToRepertoireAction(fields);
    const [row] = await rowsOf('student_repertoire', song_id);
    expect(added).toEqual({ success: true, id: row?.id });
    // `assigned_by` is a profile id, never the auth id (#1079).
    expect(row).toMatchObject({ ...fields, assigned_by: fx.teacherA.id });
    expect(await addSongToRepertoireAction(fields)).toEqual({
      error: 'This song is already in the student repertoire',
    });
    expect(await rowsOf('student_repertoire', song_id)).toHaveLength(1);
  });

  it('starting and mastering a song stores the status with its moment', async () => {
    const { id, stored } = await entry();
    const before = Date.now();
    await actAs(fx.teacherA);

    await updateRepertoireEntryAction(id, { current_status: 'started' });
    const started = await stored();
    expect(started).toMatchObject({ current_status: 'started', mastered_at: null });
    expect(Date.parse(started.started_at)).toBeGreaterThanOrEqual(before);

    await updateRepertoireEntryAction(id, { current_status: 'mastered' });
    const mastered = await stored();
    expect(mastered).toMatchObject({ current_status: 'mastered', started_at: started.started_at });
    expect(Date.parse(mastered.mastered_at)).toBeGreaterThanOrEqual(before);
  });

  it('a student changes their notes and difficulty, and nothing else', async () => {
    const { id, stored } = await entry();
    await actAs(fx.studentA1);
    const own = { student_notes: 'Mostek wychodzi', difficulty_rating: 3 };

    expect(await updateRepertoireEntryAction(id, own)).toEqual({ success: true });
    const row = await stored();
    expect(row).toMatchObject({ ...own, current_status: 'to_learn' });
    for (const more of [{ current_status: 'mastered' }, { teacher_notes: 'x' }]) {
      expect(await updateRepertoireEntryAction(id, { student_notes: 'y', ...more })).toEqual({
        error: 'student_fields',
      });
    }
    expect(await stored()).toEqual(row);
  });

  it('a song goes into the soonest scheduled lesson to come, once', async () => {
    const songId = await fx.seedSong('next-lesson');
    const add = () => addSongToNextLessonAction(fx.studentA1.id, songId);
    const lesson = (scheduled_at: string, over: Record<string, string> = {}) =>
      seedRow(fx.service, 'lessons', {
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: 'RLS next lesson',
        scheduled_at,
        ...over,
      });

    await actAs(fx.teacherA);
    await lesson('2035-01-01T10:00:00Z', { status: 'CANCELLED' });
    const ofB = { teacher_id: fx.teacherB.id, student_id: fx.studentB1.id };
    await lesson('2035-01-02T10:00:00Z', ofB);
    await lesson('2026-01-01T10:00:00Z');
    expect(await add()).toEqual({ noLesson: true });

    await lesson('2035-03-01T10:00:00Z');
    const lessonId = await lesson('2035-02-01T10:00:00Z');
    const answer = { lessonId, scheduledAt: '2035-02-01T10:00:00+00:00' };
    await actAs(fx.teacherB);
    expect(await add()).toEqual({ noLesson: true });
    await actAs(fx.teacherA);
    expect(await add()).toEqual({ success: true, ...answer });
    expect(await add()).toEqual({ alreadyInLesson: true, ...answer });
    expect(await rowsOf('lesson_songs', songId)).toMatchObject([{ lesson_id: lessonId }]);
  });
});
