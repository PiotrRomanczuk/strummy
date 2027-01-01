import { test, expect } from '../../fixtures';
import { trackDerivedRows } from '../../helpers/derived-rows';
import { adminClient, getStudentId, getAdminId } from '../../helpers/seed-ids';
import { deleteOwnStudent, insertRow } from '../../helpers/seed-rows';

/**
 * Student Lessons Read-Only E2E Tests
 *
 * Verifies that students can browse and view their lessons but cannot
 * create, edit, or delete them. Read-only access enforcement.
 *
 * A lesson is seeded via the admin client in beforeAll so tests run
 * against guaranteed data regardless of DB state.
 */

// One worker, so one seed for the whole file.
test.describe.configure({ mode: 'default' });

// Resolved at runtime from the configured test-account emails (see beforeAll).
let STUDENT_ID = '';
let TEACHER_ID = '';

let lessonId = '';
let songId = '';
let foreignStudentId = '';
// A lesson that belongs to a DIFFERENT student: the isolation test asserts the
// signed-in student can neither list nor open it.
let foreignLessonId = '';
// Link and repertoire rows the lesson triggers write for the student, who outlives the spec.
let removeDerivedRows: (() => Promise<void>) | null = null;

const RUN = Date.now();
const TITLE = `E2E Read-Only Lesson ${RUN}`;
const FOREIGN_TITLE = `E2E Foreign Student Lesson ${RUN}`;
const NOT_FOUND = 'No such lesson';
const SONG_TITLE = `E2E Read-Only Song ${RUN}`;

test.describe('Student Lessons (Read-Only)', { tag: ['@student', '@lessons'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    STUDENT_ID = await getStudentId(db);
    // Use the admin-teacher here so this suite's lesson seed doesn't collide with
    // songs-read (teacher@example.com) on the per-(teacher,student) lesson number.
    TEACHER_ID = await getAdminId(db);

    songId = await insertRow(db, 'songs', { title: SONG_TITLE, author: 'E2E', level: 'beginner' });
    removeDerivedRows = await trackDerivedRows(db, {
      teacherId: TEACHER_ID,
      studentIds: [STUDENT_ID],
      songIds: [songId],
    });
    const lessonFor = (studentId: string, title: string) =>
      insertRow(db, 'lessons', {
        teacher_id: TEACHER_ID,
        student_id: studentId,
        title,
        scheduled_at: '2030-01-10T10:00:00Z',
        status: 'SCHEDULED',
      });
    lessonId = await lessonFor(STUDENT_ID, TITLE);
    await insertRow(db, 'lesson_songs', { lesson_id: lessonId, song_id: songId });

    foreignStudentId = await insertRow(db, 'profiles', {
      full_name: `Flow Foreign Student ${RUN}`,
      is_student: true,
      is_shadow: true,
    });
    foreignLessonId = await lessonFor(foreignStudentId, FOREIGN_TITLE);
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (lessonId) await db.from('lessons').delete().eq('id', lessonId);
    await deleteOwnStudent(foreignStudentId);
    await removeDerivedRows?.();
    if (songId) await db.from('songs').delete().eq('id', songId);
  });

  test.beforeEach(async ({ page, loginAs }) => {
    await loginAs('student');
    await page.evaluate(() => localStorage.setItem('strummy-demo-welcome-seen', 'true'));
  });

  test('lessons list loads with no Create button @mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/dashboard/lessons?year=2030');

    // Verify heading
    const heading = page
      .locator('h1, h2')
      .filter({ hasText: /lesson/i })
      .first();
    await expect(heading).toBeVisible({ timeout: 15_000 });

    // The student's own row first, so the controls are not counted on a loading page.
    await expect(page.getByText(TITLE).filter({ visible: true }).first()).toBeVisible({
      timeout: 15_000,
    });

    // Verify NO create/new lesson controls are visible
    const createControls = page.locator(
      '[data-testid="create-lesson-button"], button:has-text("Create Lesson"), a:has-text("Create Lesson"), a:has-text("New Lesson"), a[href="/dashboard/lessons/new"], button[aria-label="Add new lesson"], [data-testid="new-lesson-button"]'
    );
    await expect(createControls).toHaveCount(0);
  });

  test('view lesson detail @mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // The list row now opens the slide-in detail panel (see
    // lessons-list-panel.spec.ts) rather than navigating here, so this test —
    // which is about the full detail page — goes there directly.
    await page.goto(`/dashboard/lessons/${lessonId}`);
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByRole('heading', { level: 1, name: TITLE }).filter({ visible: true })
    ).toBeVisible({ timeout: 15_000 });

    // The phone layout shows only the hour; the day is in the desktop one.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(
      page
        .locator('main')
        .getByText(/Jan(uary)? 10\b.*2030/)
        .filter({ visible: true })
        .first()
    ).toBeVisible();
  });

  test('no edit or delete controls on lesson detail @mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    // Straight to the detail page: a list row now opens the slide-in panel
    // instead of navigating (see lessons-list-panel.spec.ts).
    await page.goto(`/dashboard/lessons/${lessonId}`);
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByRole('heading', { level: 1, name: TITLE }).filter({ visible: true })
    ).toBeVisible({ timeout: 15_000 });

    // Verify no edit controls
    const editControls = page.locator(
      '[data-testid="lesson-edit-button"], a[href*="/edit"], button:has-text("Edit")'
    );
    await expect(editControls).toHaveCount(0);

    // The delete trigger is an icon button with only aria-label="Delete lesson",
    // which a has-text selector can never match — query by role + name.
    await expect(page.getByRole('button', { name: /delete/i })).toHaveCount(0);
  });

  test('lesson detail lists the songs on the lesson @mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/dashboard/lessons/${lessonId}`);
    await page.waitForLoadState('networkidle');

    // A link on desktop, plain text in the phone composition — match the text.
    await expect(
      page.locator('main').getByText(SONG_TITLE, { exact: true }).filter({ visible: true })
    ).toHaveCount(1, { timeout: 20_000 });
  });

  test("another student's lesson is neither listed nor reachable @desktop", async ({ page }) => {
    await page.setViewportSize({ width: 1920, height: 1080 });

    await page.goto('/dashboard/lessons?year=2030');
    // Same teacher, same hour: the student's own lesson is listed, the other one is not.
    await expect(page.getByText(TITLE).filter({ visible: true }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(FOREIGN_TITLE)).toHaveCount(0);
    await expect(page.locator(`a[href*="${foreignLessonId}"]`)).toHaveCount(0);

    // Direct URL: RLS hides the row, so the page must not render it.
    await page.goto(`/dashboard/lessons/${foreignLessonId}`);
    await expect(page.getByText(NOT_FOUND)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(FOREIGN_TITLE)).toHaveCount(0);

    // No teacher/admin bulk controls either.
    await expect(page.getByRole('button', { name: /bulk|import|export/i })).toHaveCount(0);
  });
});
