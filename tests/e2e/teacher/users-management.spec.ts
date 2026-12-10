import { test, expect } from '../../fixtures';
import { adminClient, getStudentId, studentEmail } from '../../helpers/seed-ids';

/**
 * Users Management E2E Tests (A6.1 / A6.2 / A6.4)
 *
 * Journeys tested:
 *  A6.1 — Users list: loads, search filters roster, status tabs (teachers have no role filter)
 *  A6.2 — Student detail: renders profile/stats/lessons/assignments
 *  A6.4 — Edit student profile: admin edits anyone (name change persists), a
 *         teacher only a student they teach (#1178)
 *
 * Teacher sees students they have lessons with (RLS-scoped). The E2E student
 * (TEST_STUDENT_EMAIL) has seeded lessons with the E2E teacher, so they appear
 * in the roster and are reachable by direct URL — both the search (A6.1) and
 * the detail (A6.2) journeys use that one account.
 * A6.4 edits as the admin; the teacher checks cover the own / not-own split.
 */

test.describe.configure({ mode: 'serial' });

// All three derived in beforeAll. This spec used to pin two hard-coded
// `@example.com` addresses and the literal name 'Test Student 1'; the accounts
// have since moved to `@dev.local` and the student is named something else
// entirely, so each literal was a separate piece of rot. There is one E2E
// student, it is the one the teacher has lessons with, and it is whoever
// TEST_STUDENT_EMAIL points at.
let STUDENT_ID = '';
let STUDENT_NAME = '';
// The search test looks on the default "Aktywni" tab, which hides archived
// people. Another run can leave the shared student archived, so the spec sets
// the status it needs and puts back whatever it found.
let STUDENT_STATUS_BEFORE: string | null = null;

test.describe('Users Management', { tag: ['@teacher', '@users'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    STUDENT_ID = await getStudentId(db);
    const { data } = await db.from('profiles').select('full_name').eq('id', STUDENT_ID).single();
    STUDENT_NAME = (data?.full_name as string) ?? '';
    expect(STUDENT_NAME, 'the E2E student needs a display name to search for').toBeTruthy();
    const { data: status } = await db
      .from('profiles')
      .select('student_status')
      .eq('id', STUDENT_ID)
      .single();
    STUDENT_STATUS_BEFORE = (status?.student_status as string | null) ?? null;
    if (STUDENT_STATUS_BEFORE !== 'active') {
      await db.from('profiles').update({ student_status: 'active' }).eq('id', STUDENT_ID);
    }
  });

  test.afterAll(async () => {
    if (!STUDENT_ID || !STUDENT_STATUS_BEFORE || STUDENT_STATUS_BEFORE === 'active') return;
    await adminClient()
      .from('profiles')
      .update({ student_status: STUDENT_STATUS_BEFORE })
      .eq('id', STUDENT_ID);
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  test('A6.1 users list loads and renders rows', async ({ page }) => {
    await page.goto('/dashboard/users');
    await page.waitForLoadState('networkidle');

    await expect(page.getByRole('heading', { name: /people|users|students/i }).first()).toBeVisible(
      {
        timeout: 15_000,
      }
    );
    // User rows are rendered as <a> links to /dashboard/users/<id>
    await expect(page.locator('a[href*="/dashboard/users/"]').first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test('A6.1 search filters roster by name/email', async ({ page }) => {
    await page.goto('/dashboard/users');
    await page.waitForLoadState('networkidle');

    const searchInput = page.locator('input[name="search"]');
    await expect(searchInput).toBeVisible({ timeout: 10_000 });

    // Search for a student that IS in the teacher's lesson list.
    // Filters apply live (debounced ~350ms) — there is no submit button.
    await searchInput.fill(studentEmail());
    await page.waitForLoadState('networkidle');

    await expect(page.locator(`text=${studentEmail()}`).first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test('A6.1 teacher filters by status tab, not by role', async ({ page }) => {
    await page.goto('/dashboard/users');
    await page.waitForLoadState('networkidle');

    // A teacher's list holds only their students, so the role filter is admin-only.
    await expect(page.locator('input[name="search"]')).toBeVisible({ timeout: 10_000 });
    await expect(page.locator('select[name="role"]')).toHaveCount(0);

    const activeTab = page.getByRole('button', { name: /^(Aktywni|Active)\b/ });
    const archivedTab = page.getByRole('button', { name: /^(Zarchiwizowani|Archived)\b/ });
    await expect(activeTab).toHaveAttribute('aria-pressed', 'true');
    // Deactivating people is admin-only, so a teacher has no "inactive" tab.
    await expect(page.getByRole('button', { name: /^(Nieaktywni|Inactive)\b/ })).toHaveCount(0);

    await archivedTab.click();
    await expect(page).toHaveURL(/studentStatus=archived/);
    await expect(archivedTab).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('text=/something went wrong|error/i')).not.toBeVisible();
  });

  test('A6.2 student detail page renders profile', async ({ page }) => {
    // Fall back to the hard-coded UUID only if the DB lookup failed (offline CI)
    const studentId = STUDENT_ID;
    await page.goto(`/dashboard/users/${studentId}`);
    await page.waitForLoadState('networkidle');

    // Student name or email should appear
    await expect(
      page
        .locator(`text=${STUDENT_NAME}`)
        .or(page.locator(`text=${studentEmail()}`))
        .first()
    ).toBeVisible({ timeout: 15_000 });
  });

  test('A6.4 admin can edit and revert a student profile name', async ({ page, loginAs }) => {
    test.setTimeout(60_000);
    const db = adminClient();
    const nameInDb = async () =>
      (await db.from('profiles').select('full_name').eq('id', STUDENT_ID).single()).data?.full_name;
    const editedName = `${STUDENT_NAME} E2E`;

    await page.context().clearCookies();
    await loginAs('admin');

    try {
      await page.goto(`/dashboard/users/${STUDENT_ID}/edit`);
      const nameInput = page.getByPlaceholder('e.g. Emma Johnson');
      await expect(nameInput).toHaveValue(STUDENT_NAME, { timeout: 15_000 });

      await nameInput.fill(editedName);
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('✓ Saved')).toBeVisible({ timeout: 15_000 });
      await expect.poll(nameInDb, { timeout: 10_000 }).toBe(editedName);
    } finally {
      // A rename left behind would break every later search for this student.
      await db.from('profiles').update({ full_name: STUDENT_NAME }).eq('id', STUDENT_ID);
    }
  });

  // #1178: a teacher edits a student they teach (the save itself is F02.6).
  test('A6.4 a teacher opens the edit form of their own student', async ({ page }) => {
    await page.goto(`/dashboard/users/${STUDENT_ID}/edit`);
    await expect(page.getByPlaceholder('e.g. Emma Johnson')).toHaveValue(STUDENT_NAME, {
      timeout: 15_000,
    });
    await expect(page).toHaveURL(new RegExp(`/dashboard/users/${STUDENT_ID}/edit$`));
  });

  test('A6.4 a teacher is redirected away from the edit route of a student not theirs', async ({
    page,
  }) => {
    // A shadow student with no lesson with anyone: not in teacher_students.
    const db = adminClient();
    const { data, error } = await db
      .from('profiles')
      .insert({
        full_name: `E2E Foreign Student ${Date.now()}`,
        is_student: true,
        is_shadow: true,
        student_status: 'active',
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed failed: ${error?.message}`);
    const foreignId = data.id as string;

    try {
      await page.goto(`/dashboard/users/${foreignId}/edit`);
      await expect
        .poll(() => new URL(page.url()).pathname, { timeout: 15_000 })
        .not.toMatch(/\/edit$/);
      await expect(page.getByPlaceholder('e.g. Emma Johnson')).toHaveCount(0);
    } finally {
      await db.from('profiles').delete().eq('id', foreignId);
    }
  });
});
