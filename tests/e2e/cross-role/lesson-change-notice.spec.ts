import type { Page } from '@playwright/test';

import { test, expect } from '../../fixtures';
import { setLessonWhen } from '../../helpers/lesson-form';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * The teacher moves or cancels a lesson in the edit form; the student finds it
 * in their notifications (database triggers on `lessons`), and the lesson
 * itself shows the new state.
 */
const RUN = Date.now();
/**
 * A year and a minute of this worker's own. A notice links to the lessons list,
 * not to the lesson, and names it by date; other workers move lessons of the
 * same student, so a shared date could be somebody else's notice.
 */
const YEAR = 2031 + (Math.floor(RUN / 60) % 50);
const MINUTE = String(RUN % 60).padStart(2, '0');

/** A click before hydration is dropped; saving the same edit twice changes nothing. */
async function saveLesson(page: Page): Promise<void> {
  await expect(async () => {
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.waitForURL(/\/dashboard\/lessons\/[0-9a-f-]{36}$/, { timeout: 8_000 });
  }).toPass({ timeout: 40_000 });
}

test.describe('Lesson change reaches the student', { tag: ['@cross-role', '@lessons'] }, () => {
  test.setTimeout(90_000);
  let lessonId = '';
  let studentId = '';

  test.beforeEach(async ({ page, loginAs }, testInfo) => {
    const db = adminClient();
    const teacherId = await getTeacherId(db);
    studentId = await getStudentId(db);
    lessonId = await insertRow(db, 'lessons', {
      teacher_id: teacherId,
      student_id: studentId,
      title: `E2E Notice Lesson ${RUN}-${testInfo.workerIndex}`,
      scheduled_at: `${YEAR}-05-06T10:${MINUTE}:00Z`,
      status: 'SCHEDULED',
    });
    await loginAs('teacher');
    await page.goto(`/dashboard/lessons/${lessonId}/edit`);
    await page.waitForLoadState('networkidle');
  });

  test.afterEach(async () => {
    const db = adminClient();
    await db.from('in_app_notifications').delete().eq('entity_id', lessonId);
    await db.from('notification_queue').delete().eq('entity_id', lessonId);
    await db.from('lessons').delete().eq('id', lessonId);
  });

  /** The student's own notices; a linked parent gets a copy of their own. */
  const noticeOf = async (type: string) => {
    const { data, error } = await adminClient()
      .from('in_app_notifications')
      .select('id, body')
      .eq('entity_id', lessonId)
      .eq('profile_id', studentId)
      .eq('notification_type', type);
    if (error) throw error;
    return data;
  };

  test('a moved lesson: the student is told the new date', async ({ page, loginAs }) => {
    await setLessonWhen(page, `${YEAR}-05-08T17:${MINUTE}`);
    await saveLesson(page);
    const notices = await noticeOf('lesson_rescheduled');
    expect(notices).toHaveLength(1);
    expect(notices[0].body).toContain(`May 8, ${YEAR} at 17:${MINUTE}`);

    await loginAs('student');
    await page.goto('/dashboard/notifications');
    await expect(
      page.getByText(new RegExp(`moved to .*May\\s+0?8, ${YEAR}.*${MINUTE}`)).first()
    ).toBeVisible({
      timeout: 15_000,
    });
    await page.goto(`/dashboard/lessons/${lessonId}`);
    await expect(
      page
        .getByText(new RegExp(`(17|5):${MINUTE}`))
        .filter({ visible: true })
        .first()
    ).toBeVisible({
      timeout: 15_000,
    });
  });

  test('a cancelled lesson: the student is told and sees it cancelled', async ({
    page,
    loginAs,
  }) => {
    await page
      .getByRole('group', { name: 'Status' })
      .getByRole('button', { name: 'Cancelled' })
      .click();
    await saveLesson(page);
    expect(await noticeOf('lesson_cancelled')).toHaveLength(1);

    await loginAs('student');
    await page.goto('/dashboard/notifications');
    await expect(
      page.getByText(new RegExp(`May\\s+0?6, ${YEAR}.*${MINUTE}.*cancelled`)).first()
    ).toBeVisible({
      timeout: 15_000,
    });
    await page.goto(`/dashboard/lessons/${lessonId}`);
    await expect(
      page
        .getByText(/cancelled/i)
        .filter({ visible: true })
        .first()
    ).toBeVisible({
      timeout: 15_000,
    });
  });
});
