import { test, expect } from '../../fixtures';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';
import { isPhoneViewport } from '../../helpers/viewport';

/**
 * Lessons list — the behaviours every browsable list must prove
 * (docs/app-blueprint/reference/LIST_TABLE_PATTERN.md §5), for the teacher POV.
 * A row opens the lesson page on every width (the slide-in panel was removed
 * 2026-12-16); an old `?selected=<id>` link redirects there.
 *
 * The row link carries only an `aria-label` (`#12 Title — Jul 22, 2026`), so
 * `a:has-text(title)` matches nothing.
 */

const RUN = Date.now();
const TITLE = `E2E List Lesson ${RUN}`;

let lessonId: string | null = null;

// Below `md` the list is `LessonsList.Mobile`: status pills and day cards, no
// newest/oldest toggle.
const NO_TOGGLE_ON_PHONES = 'Phones have no sort toggle (LessonsList.Mobile)';

test.describe('Lessons list rows', { tag: ['@teacher', '@lessons'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    const [teacherId, studentId] = await Promise.all([getTeacherId(db), getStudentId(db)]);

    // Seeded rather than created through the UI: this spec is about the list's
    // behaviour, and the create form has its own coverage.
    const { data, error } = await db
      .from('lessons')
      .insert({
        teacher_id: teacherId,
        student_id: studentId,
        title: TITLE,
        status: 'SCHEDULED',
        scheduled_at: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
      })
      .select('id')
      .single();
    expect(error, `lesson insert: ${error?.message}`).toBeNull();
    lessonId = data!.id;
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (lessonId) await db.from('lessons').delete().eq('id', lessonId);
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  test('row click opens the lesson page and Back returns to the list', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/dashboard/lessons?status=scheduled');
    await page.waitForLoadState('networkidle');

    const row = page.getByRole('link', { name: new RegExp(TITLE) }).first();
    await expect(row).toBeVisible({ timeout: 15_000 });
    await row.click();
    await page.waitForURL(`**/dashboard/lessons/${lessonId}`, { timeout: 10_000 });
    await expect(page.getByRole('heading', { level: 1, name: TITLE })).toBeVisible();

    // The filter lives in the URL, so history brings the same list back.
    await page.goBack();
    await page.waitForURL(/\/dashboard\/lessons\?status=scheduled/, { timeout: 10_000 });
  });

  test('an old ?selected= link opens the lesson page', async ({ page }) => {
    await page.goto(`/dashboard/lessons?selected=${lessonId}`);
    await page.waitForURL(`**/dashboard/lessons/${lessonId}`, { timeout: 10_000 });
  });

  // The Claude Design list (2026-10-10) is a flat table with a Newest/Oldest
  // toggle; column-header sorting and the time-bucket grouping are gone.
  test('the newest/oldest toggle flips the order through the URL', async ({ page }) => {
    test.skip(isPhoneViewport(page), NO_TOGGLE_ON_PHONES);
    await page.goto('/dashboard/lessons');
    await page.waitForLoadState('networkidle');

    await page
      .getByRole('link', { name: /Newest first/ })
      .first()
      .click();
    await page.waitForURL(/sort=oldest/, { timeout: 10_000 });

    await page
      .getByRole('link', { name: /Oldest first/ })
      .first()
      .click();
    await page.waitForURL((url) => !url.search.includes('sort=oldest'), { timeout: 10_000 });
  });

  test('a status filter narrows the list', async ({ page }) => {
    await page.goto('/dashboard/lessons?status=cancelled');
    await page.waitForLoadState('networkidle');

    // The seeded lesson is SCHEDULED, so a cancelled-only filter must hide it.
    await expect(page.getByRole('link', { name: new RegExp(TITLE) })).toHaveCount(0);
  });
});
