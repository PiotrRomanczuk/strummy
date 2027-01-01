import { test, expect } from '../../fixtures';
import { adminClient, getStudentId, studentEmail } from '../../helpers/seed-ids';
import { deleteOwnStudent, seedOwnStudent } from '../../helpers/seed-rows';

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

test.describe('Users Management', { tag: ['@teacher', '@users'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    STUDENT_ID = await getStudentId(db);
    const { data } = await db.from('profiles').select('full_name').eq('id', STUDENT_ID).single();
    STUDENT_NAME = (data?.full_name as string) ?? '';
    expect(STUDENT_NAME, 'the E2E student needs a display name to search for').toBeTruthy();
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
    // User rows are rendered as <a> links to /dashboard/users/<id>. The header's
    // "+ New" link has two variants (phone / desktop, one hidden by CSS) and is not a row.
    await expect(
      page
        .locator('a[href*="/dashboard/users/"]:not([href$="/users/new"])')
        .filter({ visible: true })
        .first()
    ).toBeVisible({ timeout: 10_000 });
  });

  test('A6.1 search filters roster by name/email', async ({ page }) => {
    await page.goto('/dashboard/users');
    await page.waitForLoadState('networkidle');

    const searchInput = page.locator('input[name="search"]');
    await expect(searchInput).toBeVisible({ timeout: 10_000 });

    // Search for a student that IS in the teacher's lesson list.
    // Filters apply live (debounced ~350ms) — there is no submit button.
    await searchInput.fill(studentEmail());
    await page.waitForURL(/[?&]search=/, { timeout: 10_000 });

    // By the row's address: a phone row has no room for the e-mail.
    const rows = page
      .locator('a[href*="/dashboard/users/"]:not([href$="/users/new"])')
      .filter({ visible: true });
    const studentId = await getStudentId(adminClient());
    await expect(rows).toHaveCount(1, { timeout: 10_000 });
    await expect(rows).toHaveAttribute('href', `/dashboard/users/${studentId}`);
  });

  test('A6.1 teacher filters by status tab, not by role', async ({ page }) => {
    // Two of its own, each with an explicit status: a new profile is "archived" by
    // default, so on a fresh stack the shared student is on both tabs.
    const db = adminClient();
    const run = Date.now();
    const ids: string[] = [];
    try {
      for (const status of ['active', 'archived']) {
        const { studentId } = await seedOwnStudent(`Flow Status ${status} ${run}`);
        ids.push(studentId);
        const { error } = await db
          .from('profiles')
          .update({ student_status: status })
          .eq('id', studentId);
        expect(error).toBeNull();
      }
      await page.goto(`/dashboard/users?search=${run}`);
      await page.waitForLoadState('networkidle');

      // A teacher's list holds only their students, so the role filter is admin-only.
      await expect(page.locator('input[name="search"]')).toBeVisible({ timeout: 10_000 });
      await expect(page.locator('select[name="role"]')).toHaveCount(0);

      const activeTab = page.getByRole('button', { name: /^(Aktywni|Active)\b/ });
      const archivedTab = page.getByRole('button', { name: /^(Zarchiwizowani|Archived)\b/ });
      await expect(activeTab).toHaveAttribute('aria-pressed', 'true');
      // Deactivating people is admin-only, so a teacher has no "inactive" tab.
      await expect(page.getByRole('button', { name: /^(Nieaktywni|Inactive)\b/ })).toHaveCount(0);

      const row = (id: string) =>
        page.locator(`a[href="/dashboard/users/${id}"]`).filter({ visible: true });
      await expect(row(ids[0])).toHaveCount(1, { timeout: 10_000 });

      await archivedTab.click();
      await expect(page).toHaveURL(/studentStatus=archived/);
      await expect(archivedTab).toHaveAttribute('aria-pressed', 'true');
      await expect(row(ids[1])).toHaveCount(1, { timeout: 10_000 });
      await expect(row(ids[0])).toHaveCount(0);
    } finally {
      for (const id of ids) await deleteOwnStudent(id);
    }
  });

  test('A6.2 student detail page renders profile', async ({ page }) => {
    await page.goto(`/dashboard/users/${STUDENT_ID}`);
    await page.waitForLoadState('networkidle');

    // Student name or email should appear
    await expect(
      page
        .locator(`text=${STUDENT_NAME}`)
        .or(page.locator(`text=${studentEmail()}`))
        .filter({ visible: true })
        .first()
    ).toBeVisible({ timeout: 15_000 });
  });

  test('A6.4 admin renames a student', async ({ page, loginAs }) => {
    test.setTimeout(60_000);
    const db = adminClient();
    // A student of its own: parallel specs look the shared one up by name.
    const name = `Flow Rename Student ${Date.now()}`;
    const { studentId } = await seedOwnStudent(name);

    try {
      await page.context().clearCookies();
      await loginAs('admin');
      await page.goto(`/dashboard/users/${studentId}/edit`);
      const nameInput = page.getByPlaceholder('e.g. Emma Johnson');
      await expect(nameInput).toHaveValue(name, { timeout: 15_000 });

      await nameInput.fill(`${name} Edited`);
      await page.getByRole('button', { name: 'Save changes' }).click();
      await expect(page.getByText('✓ Saved')).toBeVisible({ timeout: 15_000 });
      const { data } = await db.from('profiles').select('full_name').eq('id', studentId).single();
      expect(data?.full_name).toBe(`${name} Edited`);
    } finally {
      await deleteOwnStudent(studentId);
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
