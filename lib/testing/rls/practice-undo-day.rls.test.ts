/**
 * Undo of a practice session belongs to the studio's day (Europe/Warsaw), the
 * day printed next to the session. The UTC day starts there at 01:00 (in summer
 * at 02:00) at night, so sessions around midnight tell the two apart.
 *
 * The page and the database must answer alike: a button exactly for the
 * sessions the database lets go. The real actions are asked, and the database
 * also directly, as the student.
 */
import '@/tests/helpers/no-log-persist';

import { createClient } from '@supabase/supabase-js';

import { deletePracticeSession, getPracticeSessions } from '@/app/actions/practice';
import { practiceFailure } from '@/lib/services/practice-errors';

import {
  actAs,
  describeIfRls,
  readRlsEnv,
  seedTwoTeachers,
  updateRow,
  type TwoTeacherFixture,
} from './index';

/** What the clock in the studio shows, e.g. `2026-07-10 00:00:00`. */
const inStudio = (at: Date) => at.toLocaleString('sv-SE', { timeZone: 'Europe/Warsaw' });
/** The day there, `ms` from now. */
const studioDayIn = (ms: number) => inStudio(new Date(Date.now() + ms)).slice(0, 10);

/** 00:00 today in Warsaw: of the zone's two offsets, the one that reads back as midnight. */
const studioMidnight = (): Date => {
  const today = studioDayIn(0);
  const midnight = ['+01:00', '+02:00']
    .map((offset) => new Date(`${today}T00:00:00${offset}`))
    .find((at) => inStudio(at) === `${today} 00:00:00`);
  if (!midnight) throw new Error(`no midnight on ${today}`);
  return midnight;
};

describeIfRls('undo of a practice session, on the studio clock', () => {
  let fx: TwoTeacherFixture;

  // The student's sessions go with the profile in fx.cleanup().
  const sessionAt = async (createdAt: Date) => {
    const { data, error } = await fx.service
      .from('practice_sessions')
      .insert({
        student_id: fx.studentA1.id,
        duration_minutes: 15,
        created_at: createdAt.toISOString(),
      })
      .select('id')
      .single();
    if (error) throw new Error(`seed session: ${error.message}`);
    return (data as { id: string }).id;
  };
  const stillThere = async (id: string) => {
    const { data } = await fx.service.from('practice_sessions').select('id').eq('id', id);
    return (data ?? []).length === 1;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    // Fixture users are demo accounts, which may not write through the actions.
    await updateRow(fx.service, 'profiles', fx.studentA1.id, { is_development: false });
  }, 60_000);

  afterAll(async () => {
    await fx?.cleanup();
  });

  // "Today" must not end during a case, neither on this machine's clock nor on the database's:
  // within ten seconds before midnight in Warsaw the case waits until five seconds after it.
  beforeEach(async () => {
    while (studioDayIn(-5_000) !== studioDayIn(10_000)) {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  });

  it.each([
    { logged: 'at 00:00 today', offsetMs: 0, canUndo: true },
    { logged: 'in the last millisecond of yesterday', offsetMs: -1, canUndo: false },
  ])('logged $logged: undo offered and accepted = $canUndo', async ({ offsetMs, canUndo }) => {
    const id = await sessionAt(new Date(studioMidnight().getTime() + offsetMs));
    await actAs(fx.studentA1);

    const history = await getPracticeSessions();
    const shown = 'sessions' in history ? history.sessions.find((s) => s.id === id) : undefined;
    expect(shown?.canUndo).toBe(canUndo);

    await expect(deletePracticeSession(id)).resolves.toEqual(
      canUndo ? { success: true } : practiceFailure('not_same_day')
    );
    expect(await stillThere(id)).toBe(!canUndo);
  });

  it("the database itself keeps yesterday's session from its student, and lets today's go", async () => {
    const yesterday = await sessionAt(new Date(studioMidnight().getTime() - 1));
    const today = await sessionAt(studioMidnight());
    const remove = (id: string) =>
      fx.studentA1.client.from('practice_sessions').delete().eq('id', id).select('id');

    expect(await remove(yesterday)).toMatchObject({ data: [], error: null });
    expect(await stillThere(yesterday)).toBe(true);
    expect(await remove(today)).toMatchObject({ data: [{ id: today }], error: null });
    expect(await stillThere(today)).toBe(false);
  });

  it('nobody but the student removes a session, not even on the same day', async () => {
    const id = await sessionAt(new Date());
    const env = readRlsEnv();
    if (!env) throw new Error('RLS env missing');
    const visitor = createClient(env.supabaseUrl, env.anonKey, { auth: { persistSession: false } });
    const others = [fx.teacherA, fx.teacherB, fx.studentB1].map((user) => user.client);
    for (const client of [...others, visitor]) {
      const { data } = await client.from('practice_sessions').delete().eq('id', id).select('id');
      expect(data ?? []).toEqual([]);
    }
    expect(await stillThere(id)).toBe(true);
  });
});
