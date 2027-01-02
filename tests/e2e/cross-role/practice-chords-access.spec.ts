import type { Page } from '@playwright/test';

import { test, expect } from '../../fixtures';
import { adminClient, getStudentId } from '../../helpers/seed-ids';

/**
 * Who may reach the practice, exercise and chord-map surfaces (#1107, #1154, #1205) — @security.
 *
 * Real dev-stack accounts, no mocks. The only row written is the student's opt-in to the
 * chord map (`student_feature_access`, off by default): the chord-map test grants it and
 * takes it back, also when it fails.
 *  - the repertoire statistics CSV is admin only (anonymous 401, student and teacher 403, admin gets a CSV);
 *  - the exercise library is staff only (a student gets "page not found", not the list);
 *  - a student asking for the teacher's view of a chord map lands on their own chord map;
 *  - a teacher opens a student's chord map, and an unknown id is not found.
 */

const CSV = '/api/admin/repertoire-stats/csv?view=songs';
/** notFound() streams: the status can already be 200, the page says it is missing. */
const NOT_FOUND = (page: Page) => page.getByRole('heading', { name: 'Page not found' });
// Under /dashboard/users/[id] an unknown id gets the student-card not-found view (design v2 1e).
const STUDENT_NOT_FOUND = (page: Page) =>
  page.getByRole('heading', { name: /No such student|Nie ma takiego ucznia/ });
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000000';

test.describe('Practice and chord surfaces — access by role @security @cross-role', () => {
  test('the repertoire statistics CSV refuses a signed-out caller', async ({ request }) => {
    const response = await request.get(CSV);
    expect(response.status()).toBe(401);
    expect(response.headers()['content-type'] ?? '').not.toContain('text/csv');
  });

  for (const role of ['student', 'teacher'] as const) {
    test(`the repertoire statistics CSV refuses a ${role}`, async ({ page, loginAs }) => {
      await loginAs(role);
      const response = await page.request.get(CSV);
      expect(response.status()).toBe(403);
      expect(response.headers()['content-type'] ?? '').not.toContain('text/csv');
    });
  }

  test('an admin downloads the repertoire statistics CSV', async ({ page, loginAs }) => {
    await loginAs('admin');
    const response = await page.request.get(CSV);
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toContain('text/csv');
    expect(response.headers()['content-disposition']).toContain('repertoire-songs.csv');
  });

  test('a student gets "page not found" for the exercise library', async ({ page, loginAs }) => {
    await loginAs('student');
    await page.goto('/dashboard/exercises');
    await expect(NOT_FOUND(page)).toBeVisible();
  });

  test('a signed-out visitor is sent to sign in from the exercise library', async ({ page }) => {
    await page.goto('/dashboard/exercises');
    await expect(page).toHaveURL(/sign-in/);
  });

  test('a student asking for the teacher view of a chord map gets their own', async ({
    page,
    loginAs,
  }) => {
    const db = adminClient();
    const studentId = await getStudentId(db);
    // Without the opt-in the chord map sends a student to their repertoire.
    const { error } = await db
      .from('student_feature_access')
      .upsert({ student_id: studentId, feature_key: 'chord-map' });
    expect(error).toBeNull();
    try {
      await loginAs('student');
      await page.goto(`/dashboard/users/${studentId}/chord-map`);
      await expect(page).toHaveURL(/\/dashboard\/chord-map$/);
    } finally {
      await db
        .from('student_feature_access')
        .delete()
        .eq('student_id', studentId)
        .eq('feature_key', 'chord-map');
    }
  });

  test('a teacher opens a student chord map, and an unknown id is not found', async ({
    page,
    loginAs,
  }) => {
    const studentId = await getStudentId(adminClient());
    await loginAs('teacher');
    await page.goto(`/dashboard/users/${studentId}/chord-map`);
    await expect(page.getByRole('heading', { name: /^Chord map: / })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page).toHaveURL(new RegExp(`/dashboard/users/${studentId}/chord-map`));

    await page.goto(`/dashboard/users/${UNKNOWN_ID}/chord-map`);
    await expect(STUDENT_NOT_FOUND(page)).toBeVisible();
  });
});
