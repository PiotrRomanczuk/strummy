import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';

/**
 * Cross-Role Tests: Task Management
 * Verifies that Admin, Teacher, and Student roles can manage their own personal tasks.
 *
 * Labels follow the v2 board (2026-12-09, #73add5989): "New task" in the page
 * header, a "Delete task: <title>" button on the card. The old "+ New Task" /
 * "×" selectors timed out on every PR.
 */

test.describe('Task Management', { tag: ['@cross-role', '@tasks'] }, () => {
  const timestamp = Date.now();

  // Each test deletes its task through the UI; this covers a test that fails before that.
  test.afterAll(() => purgeByToken('task_management', 'title', timestamp));

  for (const role of ['admin', 'teacher', 'student'] as const) {
    test(`${role} can create and delete a task`, async ({ page, loginAs }) => {
      const title = `E2E Task ${role} ${timestamp}`;
      await loginAs(role);

      await page.goto('/dashboard/tasks');
      await page.getByRole('button', { name: 'New task' }).click();
      await page.getByPlaceholder('What needs to be done?').fill(title);
      await page.getByRole('button', { name: 'Add', exact: true }).click();

      await expect(page.getByText(title).first()).toBeVisible();

      await page
        .getByRole('button', { name: `Delete task: ${title}` })
        .first()
        .click();
      await expect(page.getByText(title)).toHaveCount(0);
    });
  }
});
