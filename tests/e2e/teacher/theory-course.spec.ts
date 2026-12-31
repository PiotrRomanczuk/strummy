import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';
import { adminClient } from '../../helpers/seed-ids';
import { deleteOwnStudent, insertRow, seedOwnStudent } from '../../helpers/seed-rows';

/**
 * A theory course from the teacher's side: write it, publish it, decide who
 * reads it. What a student then sees is `cross-role/theory-reading.spec.ts`.
 */
const RUN = Date.now();
const COURSE = `E2E Theory Course ${RUN}`;
const CHAPTER = `E2E Theory Chapter ${RUN}`;
const STUDENT = `Flow Theory Student ${RUN}`;

test.describe('Theory course (teacher)', { tag: ['@teacher', '@theory'] }, () => {
  let studentId = '';
  let teacherId = '';

  test.beforeAll(async () => {
    ({ studentId, teacherId } = await seedOwnStudent(STUDENT));
  });

  test.afterAll(async () => {
    // Chapters, access and progress go with the course.
    await purgeByToken('theoretical_courses', 'title', RUN);
    await deleteOwnStudent(studentId);
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  const seedCourse = (title: string, isPublished: boolean) =>
    insertRow(adminClient(), 'theoretical_courses', {
      title,
      created_by: teacherId,
      is_published: isPublished,
    });

  test('a new course starts as a draft', async ({ page }) => {
    await page.goto('/dashboard/theory/new');
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Course Title').fill(COURSE);
    await page.getByLabel('Description').fill('Intervals from the ground up');
    await page.getByRole('radio', { name: 'Intermediate' }).click();
    await page.getByRole('button', { name: 'Create Course' }).click();

    await expect(page.getByRole('heading', { name: COURSE })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Draft', { exact: true })).toBeVisible();
    const { data } = await adminClient()
      .from('theoretical_courses')
      .select('level, is_published, created_by')
      .eq('title', COURSE)
      .single();
    expect(data).toEqual({ level: 'intermediate', is_published: false, created_by: teacherId });
  });

  test('publishing from the course menu', async ({ page }) => {
    const id = await seedCourse(`E2E Theory Publish ${RUN}`, false);
    await page.goto(`/dashboard/theory/${id}`);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Publish' }).click();
    await expect(page.getByText('Published', { exact: true })).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await expect(page.getByText('Published', { exact: true })).toBeVisible();
  });

  test('a chapter is written, then corrected', async ({ page }) => {
    const id = await seedCourse(`E2E Theory Chapters ${RUN}`, true);
    await page.goto(`/dashboard/theory/${id}/new`);
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Chapter Title').fill(CHAPTER);
    await page.getByLabel('Content (Markdown)').fill('A **fifth** is seven frets.');
    await page.getByRole('switch', { name: 'Publish chapter' }).click();
    await page.getByRole('button', { name: 'Create Chapter' }).click();

    // Saving opens the chapter as the reader shows it.
    await expect(page.locator('strong', { hasText: 'fifth' })).toBeVisible({ timeout: 15_000 });
    const chapterPath = new URL(page.url()).pathname;
    await page.goto(`/dashboard/theory/${id}`);
    await expect(
      page.getByRole('list', { name: 'Chapters' }).getByRole('link', { name: CHAPTER })
    ).toHaveAttribute('href', chapterPath);

    await page.goto(`${chapterPath}/edit`);
    await page.waitForLoadState('networkidle');
    await page.getByLabel('Content (Markdown)').fill('A **fourth** is five frets.');
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Changes saved')).toBeVisible({ timeout: 15_000 });

    await page.goto(chapterPath);
    await expect(page.locator('strong', { hasText: 'fourth' })).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('strong', { hasText: 'fifth' })).toHaveCount(0);
  });

  test('a chapter is deleted, then the whole course', async ({ page }) => {
    const title = `E2E Theory Delete ${RUN}`;
    const id = await seedCourse(title, true);
    const chapter = `E2E Theory Gone ${RUN}`;
    const chapterId = await insertRow(adminClient(), 'theoretical_lessons', {
      course_id: id,
      title: chapter,
      is_published: true,
    });
    await page.goto(`/dashboard/theory/${id}/${chapterId}/edit`);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Delete chapter…' }).filter({ visible: true }).click();
    await page.getByRole('button', { name: 'Delete chapter', exact: true }).click();
    await expect(page.getByRole('heading', { name: title })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: chapter })).toHaveCount(0);

    await page.getByRole('button', { name: 'More actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete course…' }).click();
    await page.getByRole('button', { name: 'Delete course', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/theory$/, { timeout: 15_000 });
    await expect(page.getByText(title)).toHaveCount(0);
  });

  test('access is granted to a student and taken back', async ({ page }) => {
    const id = await seedCourse(`E2E Theory Access ${RUN}`, true);
    const granted = async () => {
      const { data, error } = await adminClient()
        .from('theoretical_course_access')
        .select('profile_id')
        .eq('course_id', id);
      if (error) throw error;
      return data.map((row) => row.profile_id);
    };
    await page.goto(`/dashboard/theory/${id}`);
    await page.waitForLoadState('networkidle');

    await page.getByRole('combobox', { name: 'Grant access' }).click();
    await page.getByRole('option', { name: STUDENT }).click();
    await page.getByRole('button', { name: 'Grant', exact: true }).click();
    await expect(page.getByText(`Access granted: ${STUDENT}.`)).toBeVisible({ timeout: 15_000 });
    expect(await granted()).toEqual([studentId]);

    await page.getByRole('button', { name: `Revoke access: ${STUDENT}` }).click();
    await page.getByRole('button', { name: 'Yes', exact: true }).click();
    await expect(page.getByText(`Access revoked: ${STUDENT}.`)).toBeVisible({ timeout: 15_000 });
    expect(await granted()).toEqual([]);
  });
});
