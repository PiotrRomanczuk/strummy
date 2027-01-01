import { test, expect } from '../../fixtures';

/**
 * LES-1 / LES-2 / IDA-5 / ASG-1 (docs/app-blueprint 90-roadmap.md, Tranche 2)
 *
 * Verifies the deleted "Coming soon" stub routes genuinely render the app's
 * not-found UI for an authenticated user.
 *
 * Note: HTTP status is NOT asserted here. This app streams these pages (a
 * `loading.tsx` boundary flushes a 200 before the async Server Component
 * resolves and calls `notFound()`), so the wire-level status is 200 even
 * though the rendered content is the not-found page — confirmed the same is
 * true for genuinely-nonexistent record ids on unrelated, pre-existing
 * `[id]` routes (e.g. `/dashboard/lessons/<random-uuid>`). That's an
 * app-wide, pre-existing Next.js streaming characteristic, not something
 * this deletion introduced, so it's out of scope here.
 */
test.describe('Deleted stub routes render not-found', { tag: ['@teacher', '@prod-safe'] }, () => {
  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  // `/dashboard/assignments/templates` and `.../templates/new` used to be in
  // this list. They were rebuilt as real screens, so asserting not-found on
  // them was testing for the absence of a shipped feature. Their behaviour is
  // covered positively by tests/e2e/teacher/assignment-templates.spec.ts.
  test('/dashboard/lessons/import renders the lesson not-found', async ({ page }) => {
    // With the stub gone, `import` falls into `lessons/[id]`, whose design v2
    // not-found (1f) says "No such lesson" instead of the generic page.
    await page.goto('/dashboard/lessons/import');
    await expect(page.getByRole('heading', { name: 'No such lesson' })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('/dashboard/users/invite renders not-found', async ({ page }) => {
    await page.goto('/dashboard/users/invite');
    // "invite" is read as a student id, so the student-card not-found view answers (design v2 1e).
    await expect(page.getByRole('heading', { name: 'No such student' })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('/dashboard/lessons/<id>/live renders not-found', async ({ page }) => {
    await page.goto('/dashboard/lessons/00000000-0000-0000-0000-000000000000/live');
    await expect(page.getByText('Page not found')).toBeVisible({ timeout: 15_000 });
  });
});
