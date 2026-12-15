/**
 * The student dashboard's "Last lesson · recap" comes only from a lesson that
 * took place (#3737): a past lesson nobody confirmed is not a recap.
 */
import '@/tests/helpers/no-log-persist';

import { actAs, describeIfRls, seedTwoTeachers, type TwoTeacherFixture } from '@/lib/testing/rls';

import { getStudentLastLesson } from './student-home-queries';

describeIfRls('getStudentLastLesson', () => {
  let fx: TwoTeacherFixture;
  const lessonIds: string[] = [];
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();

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
});
