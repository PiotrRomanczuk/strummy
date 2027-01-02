/**
 * The student dashboard's "Last lesson · recap" comes only from a lesson that
 * took place (#3737): a past lesson nobody confirmed is not a recap.
 */
import '@/tests/helpers/no-log-persist';

import { pieceMinutes } from '@/lib/services/piece-minutes';
import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import {
  getLessonHomework,
  getStudentHomeNextLesson,
  getStudentLastLesson,
  getStudentPracticeSet,
} from './student-home-queries';

describeIfRls('getStudentLastLesson', () => {
  let fx: TwoTeacherFixture;
  const lessonIds: string[] = [];
  const assignmentIds: string[] = [];
  const sessionIds: string[] = [];
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

  const seedAssignment = async (fields: Record<string, unknown>) => {
    const { data, error } = await fx.service
      .from('assignments')
      .insert({ teacher_id: fx.teacherA.id, student_id: fx.studentA1.id, ...fields })
      .select('id')
      .single();
    if (error) throw new Error(`seed assignment failed: ${error.message}`);
    assignmentIds.push(data.id);
    return data.id as string;
  };

  const seedLesson = async (status: 'SCHEDULED' | 'COMPLETED', scheduledAt: string) => {
    const { data, error } = await fx.service
      .from('lessons')
      .insert({
        teacher_id: fx.teacherA.id,
        student_id: fx.studentA1.id,
        title: `RLS last lesson ${status}`,
        scheduled_at: scheduledAt,
        status,
      })
      .select('id')
      .single();
    if (error) throw new Error(`seed lesson failed: ${error.message}`);
    lessonIds.push(data.id);
    return data.id as string;
  };

  beforeAll(async () => {
    fx = await seedTwoTeachers();
  }, 60_000);

  afterAll(async () => {
    if (sessionIds.length) await fx.service.from('practice_sessions').delete().in('id', sessionIds);
    if (assignmentIds.length) await fx.service.from('assignments').delete().in('id', assignmentIds);
    if (lessonIds.length) await fx.service.from('lessons').delete().in('id', lessonIds);
    await fx?.cleanup();
  });

  it('skips a newer past lesson nobody confirmed and returns the completed one', async () => {
    const completed = await seedLesson('COMPLETED', daysAgo(20));
    await seedLesson('SCHEDULED', daysAgo(2));

    await actAs(fx.studentA1);
    const last = await getStudentLastLesson(fx.studentA1.id, new Date());
    expect(last?.id).toBe(completed);
  });

  it('next lesson: the soonest upcoming one, with its teacher', async () => {
    const soon = await seedLesson('SCHEDULED', daysAgo(-3));
    await seedLesson('SCHEDULED', daysAgo(-10));

    await actAs(fx.studentA1);
    const next = await getStudentHomeNextLesson(fx.studentA1.id, new Date());
    expect(next?.id).toBe(soon);
    expect(next?.teacher.email).toEqual(expect.any(String));
  });

  it("homework and today's set: open assignments, practice counted per song", async () => {
    const lessonId = await seedLesson('COMPLETED', daysAgo(5));
    const songId = await fx.seedSong('home set');
    await seedAssignment({
      lesson_id: lessonId,
      song_id: songId,
      status: 'in_progress',
      daily_target_minutes: 30,
    });
    await seedAssignment({
      lesson_id: lessonId,
      title: 'RLS scales',
      status: 'completed',
      daily_target_minutes: 15,
    });
    const { data: session, error } = await fx.service
      .from('practice_sessions')
      .insert({ student_id: fx.studentA1.id, song_id: songId, duration_minutes: 10 })
      .select('id')
      .single();
    if (error) throw new Error(`seed practice failed: ${error.message}`);
    sessionIds.push(session.id);

    await actAs(fx.studentA1);
    const homework = await getLessonHomework(fx.studentA1.id, lessonId, new Date());
    expect(homework).toHaveLength(2);
    expect(homework.find((h) => h.task === 'RLS scales')).toMatchObject({
      isDone: true,
      daysPracticed: 0,
    });
    expect(homework.find((h) => h.task !== 'RLS scales')?.daysPracticed).toBe(1);

    const set = await getStudentPracticeSet(fx.studentA1.id, new Date());
    const piece = set.find((item) => item.songId === songId);
    expect(piece).toMatchObject({ isSong: true, isDoneToday: true, minutes: pieceMinutes(30) });
  });
});
