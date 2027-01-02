/**
 * Chord quiz activity by day: `chord_quiz_days` and the two page loaders built on
 * it (quiz home, history), on the real database.
 *
 * The API returns at most 1000 rows. The pages used to count days from the answers
 * themselves, so a student with 30 answers a day saw a 60-day streak as 34.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getChordQuizHistory } from '@/lib/services/chord-quiz-history-queries';
import { getChordQuizStats } from '@/lib/services/chord-quiz-stats-queries';
import {
  actAs,
  createSignedInRlsUser,
  describeIfRls,
  readRlsEnv,
  rlsRunId,
  seedTwoTeachers,
  type SeededUser,
  type TwoTeacherFixture,
} from './index';

type Round = { at: string; right: number; wrong?: number; chord?: string };
type Day = { day: string; answers: number; correct: number; rounds: number };

describeIfRls('chord quiz activity by day', () => {
  let fx: TwoTeacherFixture;
  let admin: SeededUser;
  const extra: SeededUser[] = [];

  /** Rounds as the app saves them: every answer of a round has one `created_at`. */
  const play = async (student: SeededUser, rounds: Round[]) => {
    const rows = rounds.flatMap(({ at, right, wrong = 0, chord = 'C-open' }) =>
      Array.from({ length: right + wrong }, (_, i) => ({
        student_id: student.id,
        chord_id: chord,
        selected_answer: 'C',
        is_correct: i < right,
        created_at: at,
      }))
    );
    for (let from = 0; from < rows.length; from += 500) {
      const { error } = await fx.service
        .from('chord_quiz_attempts')
        .insert(rows.slice(from, from + 500));
      if (error) throw new Error(`seed chord_quiz_attempts failed: ${error.message}`);
    }
  };
  const daysOf = async (client: SupabaseClient, student: SeededUser) => {
    const { data, error } = await client.rpc('chord_quiz_days', { p_student_id: student.id });
    return { days: (data ?? []) as Day[], code: error?.code };
  };
  const newStudent = async (label: string): Promise<SeededUser> => {
    const user = await createSignedInRlsUser(fx.service, 'student', `days-${label}-${rlsRunId()}`);
    extra.push(user);
    return user;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
    admin = await createSignedInRlsUser(fx.service, 'admin', `quiz-days-${rlsRunId()}`);
    extra.push(admin);
    await play(fx.studentA1, [
      { at: '2026-07-01T21:59:59Z', right: 1 }, // 23:59 in Warsaw
      { at: '2026-07-01T22:00:00Z', right: 0, wrong: 1 }, // midnight in Warsaw: the next day
      { at: '2026-12-10T22:59:59Z', right: 2, wrong: 1 },
      { at: '2026-12-10T23:00:00Z', right: 2 },
      { at: '2026-12-11T10:00:00Z', right: 0, wrong: 1 },
    ]);
  }, 90_000);

  afterAll(async () => {
    if (!fx) return;
    const failed: string[] = [];
    for (const user of extra) {
      const { error } = await fx.service.auth.admin.deleteUser(user.userId);
      if (error) failed.push(`${user.email}: ${error.message}`);
    }
    await fx.cleanup().catch((error: Error) => failed.push(error.message));
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 90_000);

  const OF_STUDENT_A1: Day[] = [
    { day: '2026-12-11', answers: 3, correct: 2, rounds: 2 },
    { day: '2026-12-10', answers: 3, correct: 2, rounds: 1 },
    { day: '2026-07-02', answers: 1, correct: 0, rounds: 1 },
    { day: '2026-07-01', answers: 1, correct: 1, rounds: 1 },
  ];

  it('counts answers, right answers and rounds per Warsaw day, newest first', async () => {
    expect((await daysOf(fx.studentA1.client, fx.studentA1)).days).toEqual(OF_STUDENT_A1);
  });

  it('answers their teacher and an admin, not another teacher or student', async () => {
    expect((await daysOf(fx.teacherA.client, fx.studentA1)).days).toEqual(OF_STUDENT_A1);
    expect((await daysOf(admin.client, fx.studentA1)).days).toEqual(OF_STUDENT_A1);
    expect(await daysOf(fx.teacherB.client, fx.studentA1)).toEqual({ days: [] });
    expect(await daysOf(fx.studentB1.client, fx.studentA1)).toEqual({ days: [] });
  });

  it('refuses an anonymous caller', async () => {
    const env = readRlsEnv()!;
    const anonymous = createClient(env.supabaseUrl, env.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(await daysOf(anonymous, fx.studentA1)).toEqual({ days: [], code: '42501' });
  });

  describe('60 days in a row, 30 answers a day', () => {
    // Late evening, with the October clock change inside the run.
    const NOW = new Date('2026-11-20T22:30:00Z');
    let student: SeededUser;

    beforeAll(async () => {
      student = await newStudent('long');
      const rounds = Array.from({ length: 60 }, (_, back) => {
        const day = new Date(Date.UTC(2026, 10, 20 - back)).toISOString().slice(0, 10);
        return [
          { at: `${day}T08:00:00Z`, right: 10, chord: 'C-open' },
          { at: `${day}T18:00:00Z`, right: 10, wrong: 10, chord: 'G-open' },
        ];
      });
      await play(student, rounds.flat());
      // A chord last asked a year ago, outside the heatmap.
      await play(student, [{ at: '2025-11-20T08:00:00Z', right: 1, wrong: 3, chord: 'F-barre' }]);
    }, 90_000);

    it('the quiz home shows the whole streak and today', async () => {
      await actAs(student);
      expect(await getChordQuizStats(student.id, NOW)).toMatchObject({
        streak: 60,
        answersToday: 30,
        sessionsToday: 2,
        xpToday: 200,
        totalXp: 12_010,
      });
    });

    it('the history shows every day, and every attempt per chord', async () => {
      await actAs(student);
      const history = await getChordQuizHistory(student.id, NOW);

      expect(history).toMatchObject({
        streak: 60,
        bestStreak: 60,
        answers30d: 900,
        sessions30d: 60,
        accuracy30d: 67,
      });
      expect(history.weeks.flat().filter((answers) => answers === 30)).toHaveLength(60);
      expect(history.weeks.flat().reduce((sum, answers) => sum + answers, 0)).toBe(1800);
      expect(history.chords).toEqual([
        { chordId: 'C-open', pct: 100, attempts: 600 },
        { chordId: 'G-open', pct: 50, attempts: 1200 },
        { chordId: 'F-barre', pct: 25, attempts: 4 },
      ]);
      expect(history).toMatchObject({ mastered: 1, chordsSeen: 3 });
    });
  });

  it('a student who never played gets zeros, not errors', async () => {
    const student = await newStudent('new');
    await actAs(student);
    const now = new Date('2026-12-24T18:00:00Z');

    const nothing = { streak: 0, totalXp: 0 };
    expect(await getChordQuizStats(student.id, now)).toMatchObject({
      ...nothing,
      accuracy7d: null,
    });
    expect(await getChordQuizHistory(student.id, now)).toMatchObject({
      ...nothing,
      bestStreak: 0,
      accuracy30d: null,
    });
  });
});
