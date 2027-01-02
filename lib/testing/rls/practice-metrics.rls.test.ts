/**
 * What a practice session does to the numbers kept on the student's repertoire
 * (minutes, number of sessions, last practised), and which values the database
 * takes at all. Two triggers write those numbers, one after a session is logged
 * and one after it is undone; the teacher's "needs attention" list, the roster
 * and the student's own dashboard read them.
 *
 * One session counts, whether or not the student has the song yet; undoing the
 * only one resets the numbers; a session without a song changes none. Then the
 * harder cases: several sessions at once, sessions out of order, undoing one of
 * many, a song that is deleted later.
 *
 * The student logs and undoes with their own client. The service role is used
 * only to read back and to seed a session with an older date.
 */

import { PracticeSessionInputSchema } from '@/schemas/PracticeSessionSchema';

import { describeIfRls, seedRow, seedTwoTeachers, type TwoTeacherFixture } from './index';

const MINUTE = 60_000;
const minutesAgo = (n: number) => new Date(Date.now() - n * MINUTE).toISOString();

describeIfRls('practice sessions and the repertoire numbers', () => {
  let fx: TwoTeacherFixture;

  /** Logs a session as the student; returns the stored row. */
  const log = async (songId: string | null, minutes: number, user = fx.studentA1) => {
    const { data, error } = await user.client
      .from('practice_sessions')
      .insert({ student_id: user.id, song_id: songId, duration_minutes: minutes })
      .select('id, created_at')
      .single();
    if (error) throw new Error(`log failed: ${error.message}`);
    return data as { id: string; created_at: string };
  };

  /** A session of the student with a given date. */
  const seedSessionAt = (songId: string, minutes: number, createdAt: string) =>
    seedRow(fx.service, 'practice_sessions', {
      student_id: fx.studentA1.id,
      song_id: songId,
      duration_minutes: minutes,
      created_at: createdAt,
    });

  const undo = async (id: string) => {
    const { data, error } = await fx.studentA1.client
      .from('practice_sessions')
      .delete()
      .eq('id', id)
      .select('id');
    expect(error).toBeNull();
    expect(data).toEqual([{ id }]);
  };

  /** The student's repertoire rows for the song; `last` in epoch ms, the two writers format it differently. */
  const numbers = async (songId: string, studentId = fx.studentA1.id) => {
    const { data, error } = await fx.service
      .from('student_repertoire')
      .select('total_practice_minutes, practice_session_count, last_practiced_at, current_status')
      .eq('song_id', songId)
      .eq('student_id', studentId);
    if (error) throw new Error(`read failed: ${error.message}`);
    return data.map((row) => ({
      minutes: row.total_practice_minutes,
      sessions: row.practice_session_count,
      last: row.last_practiced_at && Date.parse(row.last_practiced_at),
      status: row.current_status,
    }));
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  // Sessions and repertoire rows go with the accounts, songs are deleted by the fixture.
  afterAll(async () => {
    await fx?.cleanup();
  });

  it('puts a song the student does not have yet into the repertoire, as "to learn"', async () => {
    const songId = await fx.seedSong('first session');
    expect(await numbers(songId)).toEqual([]);

    const first = await log(songId, 15);
    expect(await numbers(songId)).toEqual([
      { minutes: 15, sessions: 1, last: Date.parse(first.created_at), status: 'to_learn' },
    ]);

    const second = await log(songId, 20);
    expect(await numbers(songId)).toEqual([
      { minutes: 35, sessions: 2, last: Date.parse(second.created_at), status: 'to_learn' },
    ]);
  });

  it('counts the first session of a song the teacher has already given', async () => {
    const songId = await fx.seedSong('given');
    await seedRow(fx.service, 'student_repertoire', {
      student_id: fx.studentA1.id,
      song_id: songId,
      assigned_by: fx.teacherA.id,
    });
    expect(await numbers(songId)).toMatchObject([{ minutes: 0, sessions: 0, last: null }]);

    const session = await log(songId, 15);
    expect(await numbers(songId)).toMatchObject([
      { minutes: 15, sessions: 1, last: Date.parse(session.created_at) },
    ]);
  });

  it('loses none of the sessions logged at the same moment', async () => {
    const songId = await fx.seedSong('at once');
    const minutes = [5, 7, 11, 13, 17, 19];
    const logged = await Promise.all(minutes.map((m) => log(songId, m)));

    const [row] = await numbers(songId);
    expect(row).toMatchObject({ minutes: 72, sessions: 6 });
    expect(row.last).toBe(Math.max(...logged.map((s) => Date.parse(s.created_at))));
  });

  it('keeps the numbers per student and per song, when logging and when undoing', async () => {
    const [shared, other] = [await fx.seedSong('shared'), await fx.seedSong('other')];
    const session = await log(shared, 10);
    await log(other, 25);
    await log(shared, 40, fx.studentB1);
    await log(null, 60);

    expect(await numbers(shared)).toMatchObject([{ minutes: 10, sessions: 1 }]);
    const others = async () => [await numbers(other), await numbers(shared, fx.studentB1.id)];
    const untouched = [[{ minutes: 25, sessions: 1 }], [{ minutes: 40, sessions: 1 }]];
    expect(await others()).toMatchObject(untouched);

    await undo(session.id);
    expect(await numbers(shared)).toMatchObject([{ minutes: 0, sessions: 0, last: null }]);
    expect(await others()).toMatchObject(untouched);
  });

  it('counts an older session that arrives later without moving "last practised" back', async () => {
    const songId = await fx.seedSong('out of order');
    const today = await log(songId, 10);
    await seedSessionAt(songId, 30, minutesAgo(3 * 24 * 60));

    expect(await numbers(songId)).toMatchObject([
      { minutes: 40, sessions: 2, last: Date.parse(today.created_at) },
    ]);
  });

  it('undoing the newest session goes back to the one before it', async () => {
    const songId = await fx.seedSong('undo newest');
    const before = minutesAgo(2 * 24 * 60);
    await seedSessionAt(songId, 30, before);
    const mistake = await log(songId, 45);
    expect(await numbers(songId)).toMatchObject([{ minutes: 75, sessions: 2 }]);

    await undo(mistake.id);
    expect(await numbers(songId)).toMatchObject([
      { minutes: 30, sessions: 1, last: Date.parse(before) },
    ]);
  });

  it('undoing an earlier session of today leaves "last practised" at the later one', async () => {
    const songId = await fx.seedSong('undo earlier');
    const earlier = await log(songId, 12);
    const later = await log(songId, 8);

    await undo(earlier.id);
    expect(await numbers(songId)).toMatchObject([
      { minutes: 8, sessions: 1, last: Date.parse(later.created_at) },
    ]);
  });

  it('undo never takes the numbers below zero', async () => {
    const songId = await fx.seedSong('below zero');
    const session = await log(songId, 50);
    // Numbers out of step with the log, as before the triggers were repaired (2026-07-18).
    await fx.service
      .from('student_repertoire')
      .update({ total_practice_minutes: 20, practice_session_count: 0 })
      .eq('song_id', songId)
      .eq('student_id', fx.studentA1.id);

    await undo(session.id);
    expect(await numbers(songId)).toMatchObject([{ minutes: 0, sessions: 0, last: null }]);
  });

  it('keeps the logged minutes when the song itself is deleted', async () => {
    const songId = await fx.seedSong('deleted later');
    const session = await log(songId, 33);
    const { error } = await fx.service.from('songs').delete().eq('id', songId);
    expect(error).toBeNull();

    expect(await numbers(songId)).toEqual([]);
    const { data } = await fx.studentA1.client
      .from('practice_sessions')
      .select('song_id, duration_minutes')
      .eq('id', session.id);
    expect(data).toEqual([{ song_id: null, duration_minutes: 33 }]);
  });

  it('adds up past the range of the column a single session is stored in', async () => {
    const songId = await fx.seedSong('long run');
    const sessions = 70; // 70 × 8 h = 33 600 min; a smallint ends at 32 767
    const { error } = await fx.studentB1.client.from('practice_sessions').insert(
      Array.from({ length: sessions }, () => ({
        student_id: fx.studentB1.id,
        song_id: songId,
        duration_minutes: 480,
      }))
    );
    expect(error).toBeNull();

    expect(await numbers(songId, fx.studentB1.id)).toMatchObject([{ minutes: 33_600, sessions }]);
    const { data: totals } = await fx.studentB1.client
      .rpc('practice_session_totals', { p_student_id: fx.studentB1.id })
      .single<{ total_minutes: number }>();
    expect(totals?.total_minutes).toBeGreaterThanOrEqual(33_600);
  });

  describe('the form schema and the table agree on what a session may hold', () => {
    const CHECK_VIOLATION = '23514';
    const OUT_OF_RANGE = '22003';

    it.each([
      ['duration_minutes', -1, CHECK_VIOLATION],
      ['duration_minutes', 0, CHECK_VIOLATION],
      ['duration_minutes', 1, null],
      ['duration_minutes', 480, null],
      ['duration_minutes', 481, CHECK_VIOLATION],
      ['duration_minutes', 40_000, OUT_OF_RANGE],
      ['bpm_practiced', 19, CHECK_VIOLATION],
      ['bpm_practiced', 20, null],
      ['bpm_practiced', 300, null],
      ['bpm_practiced', 301, CHECK_VIOLATION],
    ])('%s = %i', async (column, value, refusal) => {
      const session = { duration_minutes: 10, [column]: value };
      const { error } = await fx.studentA1.client
        .from('practice_sessions')
        .insert({ ...session, student_id: fx.studentA1.id });

      expect(error?.code ?? null).toBe(refusal);
      expect(PracticeSessionInputSchema.safeParse(session).success).toBe(refusal === null);
    });
  });
});
