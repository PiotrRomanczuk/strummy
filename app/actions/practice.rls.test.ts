/**
 * Logging and undoing practice through the real server actions, under real
 * sessions (`actAs`), on the dev stack: the action gate (`runAction`) first,
 * RLS behind it. Every write is checked by reading the table back with the
 * service role.
 *
 * @see app/actions/practice.ts
 */
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  describeIfRls,
  revalidatedPaths,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from '@/lib/testing/rls';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  deletePracticeSession,
  getPracticeSessions,
  getStudentRepertoireSongs,
  logPracticeSession,
} from './practice';

type Login = { email: string; password: string; id: string; userId: string };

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
  const logAs = async (notes: string) => {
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
    });
    await expect(getStudentRepertoireSongs()).resolves.toEqual({ songs: [] });
  });

  it("the student's own teacher reads the history, another teacher sees nothing", async () => {
    await actAs(fx.studentA1);
    const id = await logAs(`${token}-staff`);
    await actAs(fx.teacherA);
    const own = await getPracticeSessions(fx.studentA1.id);
    expect('sessions' in own && own.sessions.map((s) => s.id)).toContain(id);
    await actAs(fx.teacherB);
    await expect(getPracticeSessions(fx.studentA1.id)).resolves.toEqual({ sessions: [] });
  });

  it('refuses an anonymous visitor everything, and writes nothing', async () => {
    actAsAnonymous();
    const notes = `${token}-anon`;
    await expect(logPracticeSession({ duration_minutes: 10, notes })).resolves.toEqual({
      error: 'Unauthorized',
    });
    await expect(getPracticeSessions()).resolves.toEqual({ error: 'Unauthorized' });
    await expect(getStudentRepertoireSongs()).resolves.toEqual({ error: 'Unauthorized' });
    await expect(deletePracticeSession(sessionIds[0])).resolves.toEqual({ error: 'Unauthorized' });
    expect(await rowsNoted(notes)).toEqual([]);
  });

  it('lets a demo account read but not write', async () => {
    await actAs(demoStudent);
    const notes = `${token}-demo`;
    await expect(logPracticeSession({ duration_minutes: 10, notes })).resolves.toEqual({
      error: TEST_ACCOUNT_MUTATION_ERROR,
    });
    expect(await rowsNoted(notes)).toEqual([]);
    await expect(getPracticeSessions()).resolves.toEqual({ sessions: [] });
  });

  it('another student cannot undo a session; its owner can', async () => {
    await actAs(fx.studentA1);
    const id = await logAs(`${token}-undo`);
    await actAs(fx.studentB1);
    await expect(deletePracticeSession(id)).resolves.toEqual({
      error: 'Sessions can only be undone the same day they are logged.',
    });
    expect(await rowsNoted(`${token}-undo`)).toHaveLength(1);
    await actAs(fx.studentA1);
    await expect(deletePracticeSession(id)).resolves.toEqual({ success: true });
    expect(await rowsNoted(`${token}-undo`)).toEqual([]);
  });
});
