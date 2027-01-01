import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';
import { deleteOwnStudent, insertRow, seedOwnStudent } from '../../helpers/seed-rows';

/** The homework list narrows to one student and to a title; both live in the address. */
const RUN = Date.now();
const STUDENT = `Flow Filter Student ${RUN}`;
const SCALES = `E2E Filter Scales ${RUN}`;
const CHORDS = `E2E Filter Chords ${RUN}`;

test.describe('Homework list — filters', { tag: ['@teacher', '@assignments'] }, () => {
  let studentId = '';

  test.beforeAll(async () => {
    const seeded = await seedOwnStudent(STUDENT);
    studentId = seeded.studentId;
    for (const title of [SCALES, CHORDS]) {
      await insertRow(adminClient(), 'assignments', {
        teacher_id: seeded.teacherId,
        student_id: studentId,
        title,
        status: 'not_started',
        due_date: new Date(RUN + 7 * 86_400_000).toISOString(),
      });
    }
  });

  test.afterAll(() => deleteOwnStudent(studentId));

  test('by student, then by title', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto('/dashboard/assignments');
    await page.waitForLoadState('networkidle');
    const main = page.locator('main');
    const row = (title: string) => main.getByText(title).filter({ visible: true }).first();

    await page.getByRole('combobox', { name: 'Filter by student' }).click();
    await page.getByRole('option', { name: STUDENT }).click();
    await expect(page).toHaveURL(new RegExp(`student=${studentId}`), { timeout: 15_000 });
    await expect(row(SCALES)).toBeVisible({ timeout: 15_000 });
    await expect(row(CHORDS)).toBeVisible();

    const search = page.getByRole('searchbox', { name: 'Search assignments by title' });
    await search.fill('Filter Scales');
    await search.press('Enter');
    await expect(page).toHaveURL(/q=Filter/, { timeout: 15_000 });
    await expect(row(SCALES)).toBeVisible({ timeout: 15_000 });
    await expect(main.getByText(CHORDS)).toHaveCount(0);
  });
});
