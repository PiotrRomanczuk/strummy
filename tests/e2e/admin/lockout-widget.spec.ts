import { test, expect } from '../../fixtures';
import { clearFailedSignIns, countFailedSignIns, lockElsewhere } from '../../helpers/account-lock';
import { adminClient, getStudentId, studentEmail } from '../../helpers/seed-ids';

/**
 * IDA-3 (docs/app-blueprint/01-identity-access.md, Tranche 2) — re-mounted
 * admin lockout widget.
 *
 * Seeds five wrong passwords for the student from a place nobody uses, verifies
 * the admin dashboard lists the account and Unlock clears them, and verifies a
 * non-admin gets nothing extra.
 */

let lockedStudentId: string | null = null;

test.describe.configure({ mode: 'serial' });

test.describe('Admin lockout widget', { tag: ['@admin'] }, () => {
  test.beforeAll(async () => {
    lockedStudentId = await getStudentId(adminClient());
    await clearFailedSignIns(studentEmail());
    await lockElsewhere(studentEmail());
  });

  test.afterAll(() => clearFailedSignIns(studentEmail()));

  test('admin dashboard lists the locked account and Unlock clears it', async ({
    page,
    loginAs,
  }) => {
    test.skip(!lockedStudentId, 'Seed not created in beforeAll');
    await loginAs('admin');

    await page.goto('/dashboard?view=admin');
    await page.waitForLoadState('networkidle');

    const row = page.getByTestId(`locked-account-${lockedStudentId}`);
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row).toContainText('5 failed attempts');

    await page.getByTestId(`unlock-account-${lockedStudentId}`).click();
    await expect(row).not.toBeVisible({ timeout: 10_000 });

    await expect.poll(() => countFailedSignIns(studentEmail()), { timeout: 10_000 }).toBe(0);
  });

  test('non-admin dashboard has no locked-accounts widget', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto('/dashboard');
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('locked-accounts-list')).toHaveCount(0);
  });
});
