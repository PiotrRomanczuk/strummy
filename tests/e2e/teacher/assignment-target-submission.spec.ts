import { SHOW_ASSIGNMENT_EXTRAS } from '../../../lib/config/features';
import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';
import {
  openAssignmentExtras,
  pickFirstAssignmentStudent,
  sendAssignmentButton,
} from '../../helpers/assignment-form';

/**
 * Wave feature: assignment daily practice target + submission type (migration
 * 20260723120100). Proves the create form persists both and the detail Brief
 * card renders them — shipped with no E2E coverage, referenced columns prod
 * was missing.
 */
const ts = Date.now();
const TITLE = `E2E Assignment ${ts}`; // matches global-teardown cleanup pattern

test.describe(
  'Assignment daily target + submission type',
  { tag: ['@teacher', '@assignments'] },
  () => {
    test.beforeEach(async ({ loginAs }) => {
      await loginAs('teacher');
    });

    // Deleted in afterEach (service role) so a failure mid-test cannot leak the
    // row; the in-test API delete only ran when every step before it passed.
    let createdId: string | undefined;
    test.afterEach(async () => {
      if (createdId) await adminClient().from('assignments').delete().eq('id', createdId);
      createdId = undefined;
    });

    test('create an assignment with a 10-min target + audio submission → shows on detail', async ({
      page,
    }) => {
      test.skip(!SHOW_ASSIGNMENT_EXTRAS, 'Hidden with the assignment extras');
      test.setTimeout(120_000);

      await page.goto('/dashboard/assignments/new');
      expect(await pickFirstAssignmentStudent(page), 'a seeded student').toBe(true);
      await openAssignmentExtras(page);
      await page.locator('#assignment-title').fill(TITLE);
      await page.locator('#assignment-due').fill('2026-05-30');
      // Design v2: the daily target is a Radix Select, not a native <select>.
      await page.locator('#assignment-daily-target').click();
      await page.getByRole('option', { name: /^10 min/ }).click();
      await page.getByRole('radio', { name: 'Audio recording' }).click();

      await sendAssignmentButton(page).click();
      await page.waitForURL(/\/dashboard\/assignments\/[0-9a-f-]{36}$/, { timeout: 20_000 });
      const url = page.url();
      createdId = url.split('/').pop();

      await expect(page.getByText(TITLE).first()).toBeVisible({ timeout: 10_000 });
      // AssignmentDetailEditorial Brief card: "10 min/day" + "Submit as · Audio recording".
      await expect(page.getByText('10 min/day').first()).toBeVisible();
      await expect(page.getByText('Audio recording').first()).toBeVisible();
    });
  }
);
