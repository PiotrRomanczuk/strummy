import { test, expect } from '../../fixtures';
import { AI_OFF_REASON, IS_AI_ENABLED } from '../../helpers/ai';

/**
 * Cross-Role Access Control E2E Tests (C1 / C2)
 *
 * Journeys tested:
 *  C1 — Student blocked from admin-only routes (/dashboard/users, /dashboard/ai,
 *        /dashboard/logs); their calendar has no staff controls
 *  C2 — Data isolation: student sees only own lessons (via RLS)
 */

const DASHBOARD = /\/dashboard\/?(\?.*)?$/;

test.describe(
  'Student route restrictions (C1)',
  { tag: ['@cross-role', '@access-control', '@prod-safe'] },
  () => {
    test.describe.configure({ mode: 'serial' });

    test.beforeEach(async ({ loginAs }) => {
      await loginAs('student');
    });

    test('C1.1 student redirected away from /dashboard/users (teacher/admin only)', async ({
      page,
    }) => {
      await page.goto('/dashboard/users');
      await page.waitForLoadState('networkidle');
      await expect(page).toHaveURL(DASHBOARD);
      await expect(page.locator('text=People')).not.toBeVisible();
    });

    test('C1.2 student cannot open /dashboard/ai', async ({ page }) => {
      const response = await page.goto('/dashboard/ai');
      if (IS_AI_ENABLED) await expect(page).toHaveURL(DASHBOARD);
      // Switched off, the page does not exist for anyone.
      else expect(response?.status()).toBe(404);
    });

    test('C1.2b student redirected away from /dashboard/ai/history', async ({ page }) => {
      test.skip(!IS_AI_ENABLED, AI_OFF_REASON);
      await page.goto('/dashboard/ai/history');
      await expect(page).toHaveURL(DASHBOARD);
    });

    test('C1.3 student gets a calendar without the staff controls', async ({ page }) => {
      await page.goto('/dashboard/calendar');
      await expect(page.getByRole('heading', { level: 1, name: 'Calendar' })).toBeVisible({
        timeout: 15_000,
      });
      await expect(page.locator('a[href^="/dashboard/lessons/new"]')).toHaveCount(0);
    });

    test('C1.4 student redirected away from /dashboard/logs (admin only)', async ({ page }) => {
      await page.goto('/dashboard/logs');
      await expect(page).toHaveURL(DASHBOARD);
    });
  }
);

test.describe('Data isolation (C2)', { tag: ['@cross-role', '@rls', '@prod-safe'] }, () => {
  test.describe.configure({ mode: 'serial' });
  test('C2 student lessons list is scoped to the student, not the studio', async ({
    page,
    loginAs,
  }) => {
    // Read-only (runs on prod). Row-level isolation against a seeded foreign
    // lesson lives in student/lessons-read.spec.ts, which needs the admin client.
    await loginAs('student');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard/lessons');
    await page.waitForLoadState('networkidle');

    const main = page.locator('main');
    // The scope label renders twice (desktop and phone layout, one hidden by CSS).
    await expect(
      main.getByText('Your lessons', { exact: true }).filter({ visible: true })
    ).toBeVisible({
      timeout: 15_000,
    });
    // The staff scopes would mean the server resolved a teacher/admin view.
    await expect(main.getByText(/^(Teaching|All lessons)$/)).toHaveCount(0);
    await expect(main.locator('a[href="/dashboard/lessons/new"]')).toHaveCount(0);
  });
});
