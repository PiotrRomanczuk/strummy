/**
 * A song that enters the student's repertoire through a lesson at a stage beyond
 * "to learn" (the lesson-songs API and an approved lesson draft can attach one):
 * it gets the same dates and the same history as a song that was moved there.
 * Migration `lesson_song_first_stage_dates`.
 *
 * The songs are attached by the lesson's teacher through their own session, and
 * once by the server, which is how an approved draft is written; the outcome is
 * read back with the service client.
 */

import { LessonSongStatusEnum } from '@/schemas/LessonSchema';

import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from './index';

type Stage = (typeof LessonSongStatusEnum.options)[number];

const DATE = expect.any(String);

describeIfRls('a song first attached to a lesson at a later stage', () => {
  let fx: TwoTeacherFixture;
  let songId: string;
  let songNumber = 0;

  /** Attaches the song, as teacher A by default; a refused insert is a failure in itself. */
  const attach = async (status: Stage, client = fx.teacherA.client) => {
    const { error } = await client
      .from('lesson_songs')
      .insert({ lesson_id: fx.lessonA.id, song_id: songId, status });
    expect(error).toBeNull();
  };
  const entry = async () => {
    const { data, error } = await fx.service
      .from('student_repertoire')
      .select('student_id, current_status, started_at, mastered_at')
      .eq('song_id', songId);
    if (error) throw new Error(`student_repertoire read failed: ${error.message}`);
    expect(data).toHaveLength(1);
    return data[0];
  };
  const history = async () => {
    const { data, error } = await fx.service
      .from('song_status_history')
      .select('previous_status, new_status')
      .eq('student_id', fx.studentA1.id)
      .eq('song_id', songId)
      .order('changed_at');
    if (error) throw new Error(`song_status_history read failed: ${error.message}`);
    return data.map((row) => `${row.previous_status} → ${row.new_status}`);
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  // The lesson, repertoire and history go with the fixture's accounts and songs.
  afterAll(async () => {
    await fx?.cleanup();
  });

  beforeEach(async () => {
    songId = await fx.seedSong(`first stage ${(songNumber += 1)}`);
  });

  it.each<[Stage, { current_status: string; started_at: unknown; mastered_at: unknown }]>([
    ['to_learn', { current_status: 'to_learn', started_at: null, mastered_at: null }],
    ['started', { current_status: 'started', started_at: DATE, mastered_at: null }],
    // Exists only on a lesson song; in the repertoire it is still 'started'.
    ['slow_tempo', { current_status: 'started', started_at: DATE, mastered_at: null }],
    ['remembered', { current_status: 'remembered', started_at: DATE, mastered_at: null }],
    ['with_author', { current_status: 'with_author', started_at: DATE, mastered_at: null }],
    ['mastered', { current_status: 'mastered', started_at: DATE, mastered_at: DATE }],
  ])('at "%s": the stage, its dates and one step of history', async (stage, expected) => {
    await attach(stage);

    expect(await entry()).toEqual({ student_id: fx.studentA1.id, ...expected });
    const isBeyondToLearn = expected.current_status !== 'to_learn';
    expect(await history()).toEqual(
      isBeyondToLearn ? [`to_learn → ${expected.current_status}`] : []
    );
  });

  it('the same when the server attaches it, with nobody signed in', async () => {
    await attach('mastered', fx.service);
    expect(await entry()).toMatchObject({
      current_status: 'mastered',
      started_at: DATE,
      mastered_at: DATE,
    });
    expect(await history()).toEqual(['to_learn → mastered']);
  });

  it('does not touch the dates of a song the student already has', async () => {
    const own = { started_at: '2026-01-10T10:00:00+00:00', mastered_at: null };
    await seedRow(fx.service, 'student_repertoire', {
      student_id: fx.studentA1.id,
      song_id: songId,
      current_status: 'remembered',
      ...own,
    });

    await attach('started');

    expect(await entry()).toMatchObject({ current_status: 'remembered', ...own });
    expect(await history()).toEqual([]);
  });
});
