import { test, expect } from '../fixtures';
import { pickLessonStudentById, setLessonWhen } from '../helpers/lesson-form';
import { adminClient, getTeacherId } from '../helpers/seed-ids';

/**
 * F12 — a NON-admin teacher adds a student, sees them at once, schedules the
 * first lesson and ends the collaboration (#1073, teacher_student_links).
 * Every other flow adds students as admin, which is how "a teacher cannot see
 * a student they just added" went unnoticed.
 */
const RUN = Date.now();
// Not "E2E …": the global cleanup deletes those by name prefix mid-run.
const NAME = `Flow Own Student ${RUN}`;
const TITLE = `Flow Own Lesson ${RUN}`;

test.describe('F12 own students', { tag: ['@flow'] }, () => {
  test.describe.configure({ mode: 'serial' });
  let studentId: string | null = null;
  let teacherId = '';

  test.beforeAll(async () => {
    teacherId = await getTeacherId(adminClient());
  });

  test.afterAll(async () => {
    const db = adminClient();
    await db.from('lessons').delete().eq('title', TITLE);
    // The links cascade with the profile.
    if (studentId) await db.from('profiles').delete().eq('id', studentId);
    await db.from('profiles').delete().eq('full_name', NAME);
  });

  test('F12.1 teacher adds a student and sees them before any lesson', async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(60_000);
    await loginAs('teacher');
    await page.goto('/dashboard/users/new');
    const form = page.locator('form#create-student-form');
    await form.getByPlaceholder('e.g. Emma Johnson').fill(NAME);
    const level = form.getByRole('radio', { name: /^intermediate$/i });
    await level.click();
    await expect(level).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: 'Add student' }).first().click();
    await page.waitForURL(/\/dashboard\/users\/[0-9a-f-]{36}$/, { timeout: 45_000 });
    studentId = page.url().split('/').pop() ?? null;

    const { data: link } = await adminClient()
      .from('teacher_student_links')
      .select('source, ended_at')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId!)
      .single();
    expect(link).toMatchObject({ source: 'created', ended_at: null });

    await page.goto('/dashboard/users');
    await expect(page.getByText(NAME).filter({ visible: true }).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('F12.2 teacher schedules the first lesson for the new student', async ({
    page,
    loginAs,
  }) => {
    expect(studentId, 'F12.1 did not create a student').toBeTruthy();
    await loginAs('teacher');
    await page.goto('/dashboard/lessons/new');
    await expect(page.locator('#lesson-title')).toBeVisible({ timeout: 15_000 });
    await pickLessonStudentById(page, studentId!);
    await page.locator('#lesson-title').fill(TITLE);
    await setLessonWhen(page, '2030-05-06T10:00');
    await page.getByRole('button', { name: 'Schedule lesson' }).click();
    await page.waitForURL(/\/dashboard\/lessons\/[0-9a-f-]{36}$/, { timeout: 20_000 });

    const { data } = await adminClient()
      .from('lessons')
      .select('student_id, teacher_id')
      .eq('title', TITLE)
      .single();
    expect(data).toMatchObject({ student_id: studentId, teacher_id: teacherId });
  });

  test('F12.3 teacher ends the collaboration; the student leaves the list', async ({
    page,
    loginAs,
  }) => {
    expect(studentId, 'F12.1 did not create a student').toBeTruthy();
    await loginAs('teacher');
    await page.goto(`/dashboard/users/${studentId}`);
    const card = page.getByTestId('student-collaboration');
    await card.getByRole('button', { name: 'End collaboration' }).click();
    // The confirmation is an alert dialog in a portal, outside the card.
    await page.getByRole('alertdialog').getByRole('button', { name: 'Yes, end it' }).click();
    await page.waitForURL(/\/dashboard\/users$/, { timeout: 20_000 });
    // The rows first: an empty, still loading list has no such student either.
    await expect(
      page
        .locator('a[href*="/dashboard/users/"]:not([href$="/users/new"])')
        .filter({ visible: true })
        .first()
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(NAME)).toHaveCount(0);

    const db = adminClient();
    const { data: links } = await db
      .from('teacher_student_links')
      .select('ended_at')
      .eq('teacher_id', teacherId)
      .eq('student_id', studentId!);
    expect(links?.length).toBeGreaterThan(0);
    expect(links?.every((l) => l.ended_at !== null)).toBe(true);
    // The student and their lesson stay.
    const { count } = await db
      .from('lessons')
      .select('id', { count: 'exact', head: true })
      .eq('student_id', studentId!);
    expect(count).toBe(1);
  });
});
