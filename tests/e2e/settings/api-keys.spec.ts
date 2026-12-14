import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';

/**
 * API Keys E2E Tests (A10.3 / B8.3)
 *
 * Journeys tested:
 *  A10.3 — Admin creates a gcrm_ API key → visible in table → delete
 *  B8.3  — A student is neither offered the section nor allowed by the route
 *
 * UI: inline form (no dialog), "Create API Key" submit button.
 * Deletion asks in an AlertDialog ("Delete key"), not a browser confirm().
 * The list is a DataList: one row per key (`.ui-row`), columns from 860px up,
 * collapsed below; a few cells render twice (column + phone trail), so lookups
 * keep to what is visible. Sorting is a header link (`?sort=name`).
 * Success/error messages are inline (not toasts).
 */

test.describe.configure({ mode: 'serial' });

const RUN = Date.now();

type Page = import('@playwright/test').Page;

/** The list row that shows this key. */
const keyEntry = (page: Page, name: string) =>
  page.locator('.ui-row', { hasText: name }).filter({ visible: true }).first();

async function deleteKey(page: Page, name: string) {
  await keyEntry(page, name).getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete key' }).click();
}

const visibleText = (page: Page, text: string) =>
  page.getByText(text, { exact: true }).filter({ visible: true });

// The row's Delete button is part of what is tested; this is what removes
// the keys when a test fails before reaching it.
test.afterAll(() => purgeByToken('api_keys', 'name', RUN));

test.describe('API Keys', { tag: ['@settings', '@api-keys'] }, () => {
  test('A10.3 create an API key, see it in the table, then delete it', async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(60_000);
    await loginAs('admin');

    await page.goto('/dashboard/settings?tab=apiKeys');
    await page.waitForLoadState('networkidle');

    // "Create New API Key" section heading
    await expect(page.locator('text=/Create New API Key/i').first()).toBeVisible({
      timeout: 15_000,
    });

    const keyName = `E2E Test Key ${RUN}`;

    // Fill the inline form and submit
    await page.getByLabel('Key Name').fill(keyName);
    await page.getByRole('button', { name: 'Create API Key' }).click();

    // After creation: "API Key Created" section appears with a <code> element
    await expect(page.locator('text=/API Key Created/i').first()).toBeVisible({ timeout: 15_000 });
    const keyCode = page.locator('code').first();
    await expect(keyCode).toBeVisible({ timeout: 10_000 });
    const keyValue = (await keyCode.textContent()) ?? '';
    expect(keyValue).toMatch(/^gcrm_/);

    // Close the new-key panel
    await page.getByRole('button', { name: 'Close' }).click();

    // Key name appears in the list
    await expect(visibleText(page, keyName)).toHaveCount(1, { timeout: 10_000 });

    // Delete — confirm in the AlertDialog
    await deleteKey(page, keyName);

    // Inline success message
    await expect(page.locator('text=/API key deleted successfully/i').first()).toBeVisible({
      timeout: 10_000,
    });

    // Key no longer in the table
    await expect(visibleText(page, keyName)).toHaveCount(0, { timeout: 8_000 });
  });

  test('A10.4 API Keys table columns are sortable', async ({ page, loginAs, isMobile }) => {
    // The DataList header (the sort links) is desktop-only; phones get the collapsed rows.
    test.skip(isMobile, 'sort header is desktop-only');
    test.setTimeout(60_000);
    await loginAs('admin');

    await page.goto('/dashboard/settings?tab=apiKeys');
    await page.waitForLoadState('networkidle');

    const suffix = RUN;
    const names = [`Zebra Sort ${suffix}`, `Alpha Sort ${suffix}`];
    try {
      for (const name of names) {
        await page.getByLabel('Key Name').fill(name);
        await page.getByRole('button', { name: 'Create API Key' }).click();
        await expect(page.locator('text=/API Key Created/i').first()).toBeVisible({
          timeout: 15_000,
        });
        await page.getByRole('button', { name: 'Close' }).click();
      }

      const nameHeader = () => page.getByRole('link', { name: /^Name/ });
      await expect(nameHeader()).toBeVisible({ timeout: 10_000 });

      await nameHeader().click();
      await expect(page).toHaveURL(/sort=name/);
      const rowsAsc = page.locator('.ui-row').filter({ hasText: `Sort ${suffix}` });
      await expect(rowsAsc.first()).toContainText(`Alpha Sort ${suffix}`);

      await nameHeader().click();
      await expect(page).toHaveURL(/sort=-name/);
      const rowsDesc = page.locator('.ui-row').filter({ hasText: `Sort ${suffix}` });
      await expect(rowsDesc.first()).toContainText(`Zebra Sort ${suffix}`);
    } finally {
      for (const name of names) {
        if (await visibleText(page, name).count()) {
          await deleteKey(page, name);
          await expect(visibleText(page, name)).toHaveCount(0, { timeout: 8_000 });
        }
      }
    }
  });

  test('B8.3 a student is not offered API keys, and the route refuses them', async ({
    page,
    loginAs,
  }) => {
    // This test used to assert a student COULD mint a key. That was closed as a
    // security hole: app/dashboard/settings/page.tsx now gates the section on
    // `isAdmin || isTeacher` ("a student has no documented use for a long-lived
    // programmatic credential, and showing the section invites them to mint
    // one") and POST /api/api-keys enforces the same rule server-side. Asserting
    // the old behaviour would be asserting the vulnerability.
    await loginAs('student');

    await page.goto('/dashboard/settings?tab=apiKeys');
    await page.waitForLoadState('networkidle');

    // The settings page itself must still render — only the section is gone.
    //
    // Assert that on the CONTENT header, not the rail's "Settings" heading: the
    // rail heading is hidden below 860px (SettingsShell), so a /settings/i
    // heading only exists on screen on a desktop-width viewport. The old assertion therefore
    // passed on Desktop Chrome and failed on iPad Pro (834px) in the
    // 2026-10-11 nightly — the app was right and the assertion was wrong.
    // SettingsShell's content <h1> renders at every width, and for a student
    // `?tab=apiKeys` is resolved back to the profile tab (see
    // app/dashboard/settings/page.tsx), so "Profile" is what the shell draws.
    await expect(page.getByRole('heading', { name: /profile/i }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('text=/Create New API Key/i')).toHaveCount(0);

    // Hiding the UI is not the control; the route is. Verify it directly.
    const response = await page.request.post('/api/api-keys', {
      headers: { 'Content-Type': 'application/json' },
      data: { name: 'student-should-not-get-this' },
    });
    expect(response.status(), 'a student must be refused server-side').toBe(403);
    expect((await response.json()).error).toMatch(/teachers and admins/i);
  });
});
