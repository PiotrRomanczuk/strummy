import { test, expect } from '../../fixtures';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * A theory course from the student's side: only a granted, published course
 * is there; chapters open one after another; a question reaches the teacher
 * and the answer comes back.
 */
const RUN = Date.now();
const GRANTED = `E2E Theory Granted ${RUN}`;
const NOT_GRANTED = `E2E Theory Not Granted ${RUN}`;
const FIRST = `E2E Theory First ${RUN}`;
const SECOND = `E2E Theory Second ${RUN}`;
const QUESTION = `Why seven frets? ${RUN}`;
const ANSWER = `Because of the tuning. ${RUN}`;

test.describe('Theory course (student)', { tag: ['@student', '@theory', '@permissions'] }, () => {
  let courseId = '';
  let otherCourseId = '';
  let firstId = '';
  let secondId = '';
  let otherChapterId = '';

  // Fresh rows for every test: finishing a chapter changes what the next one sees.
  test.beforeEach(async () => {
    const db = adminClient();
    const [teacherId, studentId] = await Promise.all([getTeacherId(db), getStudentId(db)]);
    const course = { created_by: teacherId, is_published: true };
    courseId = await insertRow(db, 'theoretical_courses', { ...course, title: GRANTED });
    otherCourseId = await insertRow(db, 'theoretical_courses', { ...course, title: NOT_GRANTED });
    const chapter = (course_id: string, title: string, sort_order: number) =>
      insertRow(db, 'theoretical_lessons', {
        course_id,
        title,
        sort_order,
        content: `Text of ${title}`,
        is_published: true,
      });
    firstId = await chapter(courseId, FIRST, 1);
    secondId = await chapter(courseId, SECOND, 2);
    otherChapterId = await chapter(otherCourseId, `E2E Theory Hidden ${RUN}`, 1);
    await insertRow(db, 'theoretical_course_access', {
      course_id: courseId,
      profile_id: studentId,
      granted_by: teacherId,
    });
  });

  test.afterEach(async () => {
    const db = adminClient();
    const { data: questions } = await db
      .from('theoretical_lesson_questions')
      .select('id')
      .in('lesson_id', [firstId, secondId]);
    const entityIds = [courseId, firstId, secondId, ...(questions ?? []).map((q) => q.id)];
    await db.from('in_app_notifications').delete().in('entity_id', entityIds);
    // Chapters, access, progress and questions go with the course.
    const { error } = await db
      .from('theoretical_courses')
      .delete()
      .in('id', [courseId, otherCourseId]);
    if (error) throw error;
  });

  test('a course that was not granted stays out of reach', async ({ page, loginAs }) => {
    await loginAs('student');
    await page.goto('/dashboard/theory');
    await expect(page.getByRole('link', { name: new RegExp(GRANTED) })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(NOT_GRANTED)).toHaveCount(0);

    for (const path of [otherCourseId, `${otherCourseId}/${otherChapterId}`]) {
      await page.goto(`/dashboard/theory/${path}`);
      await expect(page.getByText('This course is not available to you')).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.getByText(NOT_GRANTED)).toHaveCount(0);
      await expect(page.getByText(`E2E Theory Hidden ${RUN}`)).toHaveCount(0);
    }
  });

  test('finishing a chapter opens the next one', async ({ page, loginAs }) => {
    await loginAs('student');
    await page.goto(`/dashboard/theory/${courseId}/${secondId}`);
    await expect(page.getByText('This chapter is still locked')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(`Text of ${SECOND}`)).toHaveCount(0);

    await page.goto(`/dashboard/theory/${courseId}/${firstId}`);
    await expect(page.getByText(`Text of ${FIRST}`)).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Finish and go on' }).click();
    await expect(page).toHaveURL(new RegExp(secondId), { timeout: 15_000 });
    await expect(page.getByText(`Text of ${SECOND}`)).toBeVisible({ timeout: 15_000 });

    await page.goto(`/dashboard/theory/${courseId}`);
    await expect(page.getByText('Chapters finished: 1 of 2')).toBeVisible({ timeout: 15_000 });
  });

  test('a question is answered by the teacher', async ({ page, loginAs }) => {
    await loginAs('student');
    await page.goto(`/dashboard/theory/${courseId}/${firstId}`);
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Your question').fill(QUESTION);
    await page.getByRole('button', { name: 'Send the question' }).click();
    await expect(page.getByText('Waiting for an answer')).toBeVisible({ timeout: 15_000 });

    await loginAs('teacher');
    await page.goto(`/dashboard/theory/${courseId}`);
    await page.waitForLoadState('networkidle');
    const asked = page.getByRole('listitem').filter({ hasText: QUESTION });
    await asked.getByLabel('Answer').fill(ANSWER);
    await asked.getByRole('button', { name: 'Answer', exact: true }).click();
    // Checked in the database: an answered question leaves the "without an answer" list.
    await expect
      .poll(
        async () => {
          const { data } = await adminClient()
            .from('theoretical_lesson_questions')
            .select('answer')
            .eq('lesson_id', firstId)
            .single();
          return data?.answer;
        },
        { timeout: 15_000 }
      )
      .toBe(ANSWER);

    await loginAs('student');
    await page.goto(`/dashboard/theory/${courseId}/${firstId}`);
    await expect(page.getByText(ANSWER)).toBeVisible({ timeout: 15_000 });
  });
});
