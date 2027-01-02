/**
 * Logging and undoing practice through the real server actions, under real
 * sessions (`actAs`), on the dev stack: the action gate (`runAction`) first,
 * RLS behind it. Every write is checked by reading the table back with the
 * service role. Failures carry a code and a fixed Polish text (#2897).
 *
 * @see app/actions/practice.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  revalidatedPaths,
  rlsSongTitle,
  seedRow,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { withFailingRequest } from '@/lib/testing/rls/failing-request';
import { practiceFailure } from '@/lib/services/practice-errors';
import { PRACTICE_HISTORY_LIMIT, readPracticeHistory } from '@/lib/services/practice-history';
import {
  deletePracticeSession,
  getPracticeSessions,
  getStudentRepertoireSongs,
  logPracticeSession,
} from './practice';

type Login = { email: string; password: string; id: string; userId: string };

const NO_TOTALS = { sessionCount: 0, totalMinutes: 0 };

describeIfRls('practice actions on the real database', () => {
  let fx: TwoTeacherFixture;
  let demoStudent: Login;
  const token = `rls-practice-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const sessionIds: string[] = [];

  const rowsNoted = async (notes: string) => {
    const { data } = await fx.service
      .from('practice_sessions')
      .select('id, student_id')
      .eq('notes', notes);
    return data ?? [];
  };
  /** Log as the signed-in user and remember the id for cleanup. */
  const logAs = async (notes?: string) => {
    const result = await logPracticeSession({ duration_minutes: 20, notes });
    if (!('sessionId' in result)) throw new Error(`log failed: ${result.error}`);
    sessionIds.push(result.sessionId);
    return result.sessionId;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts by default, which the gate blocks from writing.
    for (const user of [fx.studentA1, fx.studentB1]) {
      await updateRow(fx.service, 'profiles', user.id, { is_development: false });
    }
    demoStudent = await createRlsUser(fx.service, 'student', `practice-demo-${token}`);
  }, 60_000);

  afterAll(async () => {
    if (sessionIds.length > 0) {
      await fx.service.from('practice_sessions').delete().in('id', sessionIds);
    }
    await fx.service.from('practice_sessions').delete().like('notes', `${token}%`);
    if (demoStudent) await fx.service.auth.admin.deleteUser(demoStudent.userId);
    await fx?.cleanup();
  });

  it('a student logs a session under their profile id and sees it in the history', async () => {
    await actAs(fx.studentA1);
    const id = await logAs(`${token}-own`);
    expect(await rowsNoted(`${token}-own`)).toEqual([{ id, student_id: fx.studentA1.id }]);
    expect(revalidatedPaths).toContain('/dashboard/practice');
    await expect(getPracticeSessions()).resolves.toEqual({
      sessions: [expect.objectContaining({ id, canUndo: true })],
      totals: { sessionCount: 1, totalMinutes: 20 },
    });
    await expect(getStudentRepertoireSongs()).resolves.toEqual({ songs: [] });
  });

  it('a session logged with minutes only has no tempo, song or note', async () => {
    await actAs(fx.studentA1);
    const id = await logAs();
    const { data } = await fx.service
      .from('practice_sessions')
      .select('duration_minutes, bpm_practiced, song_id, notes')
      .eq('id', id);
    expect(data).toEqual([
      { duration_minutes: 20, bpm_practiced: null, song_id: null, notes: null },
    ]);
  });

  it('offers the songs of the own active repertoire, and logs one of them', async () => {
    const song = {
      mine: await fx.seedSong('practice-mine'),
      hidden: await fx.seedSong('practice-hidden'),
      theirs: await fx.seedSong('practice-theirs'),
    };
    await updateRow(fx.service, 'songs', song.mine, { author: 'RLS author' });
    const entry = (student_id: string, song_id: string, is_active = true) =>
      seedRow(fx.service, 'student_repertoire', { student_id, song_id, is_active });
    await entry(fx.studentA1.id, song.mine);
    await entry(fx.studentA1.id, song.hidden, false);
    await entry(fx.studentB1.id, song.theirs);

    await actAs(fx.studentA1);
    await expect(getStudentRepertoireSongs()).resolves.toEqual({
      songs: [{ songId: song.mine, title: rlsSongTitle('practice-mine'), author: 'RLS author' }],
    });
    await expect(
      withFailingRequest({ table: 'student_repertoire' }, getStudentRepertoireSongs)
    ).resolves.toEqual(practiceFailure('load_failed'));

    const notes = `${token}-song`;
    const logged = { duration_minutes: 35, bpm_practiced: 90, song_id: song.mine, notes };
    await expect(logPracticeSession(logged)).resolves.toMatchObject({ success: true });
    const { data } = await fx.service
      .from('practice_sessions')
      .select('student_id, duration_minutes, bpm_practiced, song_id, notes')
      .eq('notes', notes);
    expect(data).toEqual([{ student_id: fx.studentA1.id, ...logged }]);
  });

  it.each([
    [0, 'Czas musi wynosić co najmniej 1 minutę'],
    [481, 'Czas nie może przekraczać 8 godzin'],
    [15.5, 'Czas musi być liczbą całkowitą'],
  ])('refuses a session of %s minutes and stores nothing', async (duration_minutes, message) => {
    await actAs(fx.studentA1);
    const notes = `${token}-minutes`;
    await expect(logPracticeSession({ duration_minutes, notes })).resolves.toEqual(
      practiceFailure('invalid_input', message)
    );
    expect(await rowsNoted(notes)).toEqual([]);
  });

  it('counts every session in the totals, not only the listed ones', async () => {
    const count = PRACTICE_HISTORY_LIMIT + 5;
    const rows = Array.from({ length: count }, (_, i) => ({
      student_id: fx.studentB1.id,
      duration_minutes: 10 + (i % 3),
      notes: `${token}-bulk`,
    }));
    const { error } = await fx.service.from('practice_sessions').insert(rows);
    if (error) throw new Error(`seed failed: ${error.message}`);
    const minutes = rows.reduce((sum, row) => sum + row.duration_minutes, 0);

    await actAs(fx.studentB1);
    const history = await getPracticeSessions();
    expect('sessions' in history && history.sessions).toHaveLength(PRACTICE_HISTORY_LIMIT);
    expect('totals' in history && history.totals).toEqual({
      sessionCount: count,
      totalMinutes: minutes,
    });
  });

  it("the student's own teacher reads the history, another teacher sees nothing", async () => {
    await actAs(fx.studentA1);
    const id = await logAs(`${token}-staff`);
    await actAs(fx.teacherA);
    const own = await getPracticeSessions(fx.studentA1.id);
    expect('sessions' in own && own.sessions.map((s) => s.id)).toContain(id);
    expect('totals' in own && own.totals.sessionCount).toBeGreaterThanOrEqual(2);
    await actAs(fx.teacherB);
    await expect(getPracticeSessions(fx.studentA1.id)).resolves.toEqual({
      sessions: [],
      totals: NO_TOTALS,
    });
  });

  it('gives a failed read and a failed write their codes, not an empty history', async () => {
    await actAs(fx.studentA1);
    // Postgres refuses an id that is not a uuid (22P02): the read fails as a whole.
    await expect(readPracticeHistory('not-a-uuid')).resolves.toBeNull();
    await expect(getPracticeSessions('not-a-uuid')).resolves.toEqual(
      practiceFailure('invalid_input')
    );
    // A song that does not exist breaks the foreign key (23503).
    const missingSong = '00000000-0000-4000-8000-000000000000';
    await expect(
      logPracticeSession({ duration_minutes: 5, song_id: missingSong, notes: `${token}-fk` })
    ).resolves.toEqual(practiceFailure('save_failed'));
    await expect(
      logPracticeSession({ duration_minutes: 5, notes: 'x'.repeat(501) })
    ).resolves.toEqual(practiceFailure('invalid_input', 'Notatka może mieć najwyżej 500 znaków'));
    await expect(deletePracticeSession('not-a-uuid')).resolves.toEqual(
      practiceFailure('invalid_input')
    );
    expect(await rowsNoted(`${token}-fk`)).toEqual([]);
  });

  it('refuses an anonymous visitor everything, and writes nothing', async () => {
    actAsAnonymous();
    const notes = `${token}-anon`;
    const refused = practiceFailure('unauthorized');
    await expect(logPracticeSession({ duration_minutes: 10, notes })).resolves.toEqual(refused);
    await expect(getPracticeSessions()).resolves.toEqual(refused);
    await expect(getStudentRepertoireSongs()).resolves.toEqual(refused);
    await expect(deletePracticeSession(sessionIds[0])).resolves.toEqual(refused);
    expect(await rowsNoted(notes)).toEqual([]);
  });

  it('lets a demo account read but not write', async () => {
    await actAs(demoStudent);
    const notes = `${token}-demo`;
    await expect(logPracticeSession({ duration_minutes: 10, notes })).resolves.toEqual(
      practiceFailure('demo_blocked')
    );
    expect(await rowsNoted(notes)).toEqual([]);
    await expect(getPracticeSessions()).resolves.toEqual({ sessions: [], totals: NO_TOTALS });
  });

  it('another student cannot undo a session; its owner can', async () => {
    await actAs(fx.studentA1);
    const id = await logAs(`${token}-undo`);
    await actAs(fx.studentB1);
    await expect(deletePracticeSession(id)).resolves.toEqual(practiceFailure('not_same_day'));
    expect(await rowsNoted(`${token}-undo`)).toHaveLength(1);
    await actAs(fx.studentA1);
    const failing = { method: 'DELETE', table: 'practice_sessions' };
    await expect(withFailingRequest(failing, () => deletePracticeSession(id))).resolves.toEqual(
      practiceFailure('delete_failed')
    );
    expect(await rowsNoted(`${token}-undo`)).toHaveLength(1);
    await expect(deletePracticeSession(id)).resolves.toEqual({ success: true });
    expect(await rowsNoted(`${token}-undo`)).toEqual([]);
  });
});
