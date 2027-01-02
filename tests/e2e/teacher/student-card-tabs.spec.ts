import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';
import { deleteOwnStudent, insertRow, seedOwnStudent } from '../../helpers/seed-rows';

/**
 * The student's card as the teacher works with it: the Lessons, Repertoire and
 * Practice tabs show that student's rows, a stage set on the card is saved, and a
 * song can be taken out of the repertoire.
 */
const RUN = Date.now();
const STUDENT = `Flow Card Student ${RUN}`;
const SONG = `E2E Card Song ${RUN}`;
const PAST_LESSON = `E2E Card Past Lesson ${RUN}`;
const NEXT_LESSON = `E2E Card Next Lesson ${RUN}`;
const PRACTICE_NOTE = `Slow bars ${RUN}`;

test.describe('Student card — tabs', { tag: ['@teacher'] }, () => {
  let studentId = '';
  let songId = '';
  let lessonId = '';

  test.beforeAll(async () => {
    const db = adminClient();
    const seeded = await seedOwnStudent(STUDENT);
    studentId = seeded.studentId;
    const lesson = { teacher_id: seeded.teacherId, student_id: studentId };
    await insertRow(db, 'lessons', {
      ...lesson,
      title: PAST_LESSON,
      scheduled_at: new Date(Date.now() - 7 * 86_400_000).toISOString(),
      status: 'COMPLETED',
    });
    lessonId = await insertRow(db, 'lessons', {
      ...lesson,
      title: NEXT_LESSON,
      scheduled_at: '2031-03-04T15:00:00Z',
      status: 'SCHEDULED',
    });
    songId = await insertRow(db, 'songs', { title: SONG, author: 'E2E Card', level: 'beginner' });
    await insertRow(db, 'student_repertoire', {
      student_id: studentId,
      song_id: songId,
      current_status: 'to_learn',
      added_by_student: true,
    });
    await insertRow(db, 'practice_sessions', {
      student_id: studentId,
      song_id: songId,
      duration_minutes: 25,
      notes: PRACTICE_NOTE,
    });
  });

  test.afterAll(async () => {
    await deleteOwnStudent(studentId);
    if (songId) await adminClient().from('songs').delete().eq('id', songId);
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  test('Lessons lists past and planned lessons and opens one', async ({ page }) => {
    await page.goto(`/dashboard/users/${studentId}?tab=lessons`);
    const past = page.getByRole('link', { name: new RegExp(PAST_LESSON) });
    const next = page.getByRole('link', { name: new RegExp(NEXT_LESSON) });
    await expect(past).toContainText('Completed', { timeout: 15_000 });
    await expect(next).toContainText('Scheduled');
    await next.click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/lessons/${lessonId}$`), {
      timeout: 25_000,
    });
  });

  test('Repertoire shows what the student picked, and a new stage is saved', async ({ page }) => {
    await page.goto(`/dashboard/users/${studentId}?tab=repertoire`);
    await expect(page.getByRole('link', { name: new RegExp(SONG) })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('student-picked-badge')).toBeVisible();

    const stage = page.getByRole('combobox', { name: `Status for ${SONG}` });
    await expect(stage).toHaveText('To learn');
    await stage.click();
    await page.getByRole('option', { name: 'Remembered', exact: true }).click();
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from('student_repertoire')
              .select('current_status')
              .eq('student_id', studentId)
              .eq('song_id', songId)
              .single()
          ).data?.current_status,
        { timeout: 10_000 }
      )
      .toBe('remembered');
    await page.reload();
    await expect(stage).toHaveText('Remembered', { timeout: 15_000 });
  });

  test("Practice shows the student's session and this week's minutes", async ({ page }) => {
    await page.goto(`/dashboard/users/${studentId}`);
    await expect(page.getByTestId('student-practice-minutes')).toContainText('25', {
      timeout: 15_000,
    });
    await page.getByRole('tab', { name: 'Practice Log' }).click();
    await expect(page).toHaveURL(/tab=practice/);
    await expect(page.getByText(PRACTICE_NOTE)).toBeVisible();
    await expect(page.getByText(SONG)).toBeVisible();
  });

  // Last: it removes the row the tests above read.
  test('a song taken out of the repertoire is gone, its practice stays', async ({ page }) => {
    await page.goto(`/dashboard/users/${studentId}?tab=repertoire`);
    const song = page.getByRole('link', { name: new RegExp(SONG) });
    await expect(song).toBeVisible({ timeout: 15_000 });
    await page.getByRole('button', { name: `Remove ${SONG} from the repertoire` }).click();
    const dialog = page.getByRole('alertdialog');
    await dialog.getByRole('button', { name: 'Remove' }).click();
    // The page behind an open dialog is hidden from role locators: wait it out.
    await expect(dialog).toHaveCount(0);
    await expect
      .poll(
        async () =>
          (
            await adminClient()
              .from('student_repertoire')
              .select('id')
              .eq('student_id', studentId)
              .eq('song_id', songId)
          ).data,
        { timeout: 10_000 }
      )
      .toEqual([]);
    await expect(song).toHaveCount(0, { timeout: 15_000 });
    await page.getByRole('tab', { name: 'Practice Log' }).click();
    await expect(page.getByText(PRACTICE_NOTE)).toBeVisible();
  });
});
