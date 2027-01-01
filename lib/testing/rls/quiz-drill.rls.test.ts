/**
 * A chord drill set by a teacher, from the quiz page to the finished assignment:
 * the real page, the real save action and the database function behind it, as
 * signed-in students. The function's own checks are in chord-drill-rpc.rls.test.ts.
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { submitChordQuizSession } from '@/app/actions/chord-quiz';
import QuizPage from '@/app/dashboard/skills/chord-quiz/page';
import {
  actAs,
  createServiceClient,
  createSignedInRlsUser,
  describeIfRls,
  rlsRunId,
  seedRow,
  type SeededUser,
} from './index';

const CHORDS = ['C-open', 'G-open', 'Am-open'];
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';
type QuizProps = {
  drill?: { assignmentId: string; chordIds: string[] };
  dueChordIds?: string[];
};

const answer = (chordId: string, isRight = true) => ({
  chord_id: chordId,
  selected_answer: 'C',
  is_correct: isRight,
  response_time_ms: 900,
});

describeIfRls("a teacher's chord drill, from the page to the assignment", () => {
  const service = () => createServiceClient();
  const users: SeededUser[] = [];
  const assignments: string[] = [];
  let teacher: SeededUser;
  let student: SeededUser;
  let otherStudent: SeededUser;

  /** A real account: the save action refuses development accounts by design. */
  const person = async (role: 'teacher' | 'student', label: string): Promise<SeededUser> => {
    const tag = `drill-${label}-${rlsRunId()}`;
    const user = await createSignedInRlsUser(service(), role, tag, { is_development: false });
    users.push(user);
    return user;
  };
  const assign = async (extra: Record<string, unknown> = {}): Promise<string> => {
    const id = await seedRow(service(), 'assignments', {
      teacher_id: teacher.id,
      student_id: student.id,
      title: `RLS drill ${rlsRunId()}`,
      chord_drill: { chord_ids: CHORDS },
      ...extra,
    });
    assignments.push(id);
    return id;
  };
  const stored = async (id: string) => {
    const { data, error } = await service()
      .from('assignments')
      .select('status, chord_drill_result')
      .eq('id', id)
      .single();
    if (error) throw new Error(error.message);
    return data as { status: string; chord_drill_result: Record<string, unknown> | null };
  };
  const answersOf = async (user: SeededUser) => {
    const { data } = await service()
      .from('chord_quiz_attempts')
      .select('chord_id, is_correct')
      .eq('student_id', user.id);
    return data ?? [];
  };
  const openQuiz = async (drill: string): Promise<QuizProps> =>
    (await QuizPage({ searchParams: Promise.resolve({ drill }) })).props;

  beforeAll(async () => {
    teacher = await person('teacher', 'teacher');
    student = await person('student', 'student');
    otherStudent = await person('student', 'other');
  }, 90_000);

  afterAll(async () => {
    const failed: string[] = [];
    if (assignments.length > 0) {
      const { error } = await service().from('assignments').delete().in('id', assignments);
      if (error) failed.push(`assignments: ${error.message}`);
    }
    for (const user of users) {
      const { error } = await service().auth.admin.deleteUser(user.userId);
      if (error) failed.push(`${user.email}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 90_000);

  it('the page opens it for its student, with the chords the teacher picked', async () => {
    const id = await assign();
    await actAs(student);
    expect((await openQuiz(id)).drill).toEqual({ assignmentId: id, chordIds: CHORDS });
  });

  it.each([
    ['another student opens it', {}, true],
    ['it was cancelled', { status: 'cancelled' }, false],
    ['it was deleted', { deleted_at: '2026-01-01T00:00:00Z' }, false],
    ['the assignment has no drill', { chord_drill: null }, false],
  ])('the page shows the ordinary quiz when %s', async (_name, extra, isOther) => {
    const id = await assign(extra);
    await actAs(isOther ? otherStudent : student);
    expect(await openQuiz(id)).toMatchObject({ dueChordIds: [] });
    expect((await openQuiz(id)).drill).toBeUndefined();
  });

  it.each([UNKNOWN_ID, 'not-an-id', ''])('and for the address ?drill=%s', async (id) => {
    await actAs(student);
    expect((await openQuiz(id)).drill).toBeUndefined();
  });

  it('a finished round completes the assignment, and its teacher reads the score', async () => {
    const id = await assign();
    await actAs(student);
    const before = (await answersOf(student)).length;

    const round = [answer('C-open'), answer('G-open', false), answer('Am-open')];
    expect(await submitChordQuizSession(round, id)).toEqual({ success: true, inserted: 3 });

    const { data } = await teacher.client
      .from('assignments')
      .select('status, chord_drill_result')
      .eq('id', id)
      .single();
    expect(data).toEqual({
      status: 'completed',
      chord_drill_result: { score: 2, total: 3, completed_at: expect.any(String) },
    });
    expect((await answersOf(student)).length).toBe(before + 3);
  });

  it('a round sent again, its first reply lost, is stored and scheduled once', async () => {
    const id = await assign();
    await actAs(student);
    const before = (await answersOf(student)).length;
    const schedule = async () => {
      const { data } = await service()
        .from('chord_srs')
        .select('chord_id, repetitions, interval_days, ease_factor')
        .eq('student_id', student.id)
        .order('chord_id');
      return data;
    };
    const round = ['C-open', 'G-open'].map((chord) => ({
      ...answer(chord),
      id: crypto.randomUUID(),
    }));

    expect(await submitChordQuizSession(round, id)).toEqual({ success: true, inserted: 2 });
    const [scheduled, completed] = [await schedule(), await stored(id)];
    expect(await submitChordQuizSession(round, id)).toEqual({ success: true, inserted: 0 });

    expect((await answersOf(student)).length).toBe(before + 2);
    expect(await schedule()).toEqual(scheduled);
    expect(await stored(id)).toMatchObject({
      status: completed.status,
      chord_drill_result: { score: 2, total: 2 },
    });
  });

  it.each([
    ['is cancelled', { status: 'cancelled' }, false, 'drill_closed'],
    ['is another student’s', {}, true, 'drill_not_yours'],
  ])(
    'a drill that %s takes no result, and the caller is told',
    async (_name, extra, isOther, reason) => {
      const id = await assign(extra);
      const before = await stored(id);
      await actAs(isOther ? otherStudent : student);

      expect(await submitChordQuizSession([answer('C-open')], id)).toEqual({
        error: reason,
      });
      expect(await stored(id)).toEqual(before);
    }
  );

  it('refuses a drill reference that is not an id', async () => {
    await actAs(student);
    const refused = await submitChordQuizSession([answer('C-open')], "' or 1=1 --");
    expect(refused).toEqual({ error: 'drill_missing' });
  });
});
