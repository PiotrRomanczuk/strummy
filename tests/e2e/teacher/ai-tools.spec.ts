import { test, expect } from '../../fixtures';
import { AI_OFF_REASON, IS_AI_ENABLED } from '../../helpers/ai';
import { deleteOwnStudent, seedOwnStudent } from '../../helpers/seed-rows';

/**
 * The AI tools page: both tools are there and work on the teacher's own
 * students. Nothing is generated here, so it needs no AI provider; the
 * generation itself is covered by the `@ai` specs.
 */
const STUDENT = `Flow AI Student ${Date.now()}`;

test.describe('AI tools page', { tag: ['@teacher'] }, () => {
  test.skip(!IS_AI_ENABLED, AI_OFF_REASON);

  let studentId = '';

  test.beforeAll(async () => {
    ({ studentId } = await seedOwnStudent(STUDENT));
  });

  test.afterAll(() => deleteOwnStudent(studentId));

  test('a teacher picks one of their students for the progress analysis', async ({
    page,
    loginAs,
  }) => {
    await loginAs('teacher');
    await page.goto('/dashboard/ai');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: 'Generate Email Draft' })).toBeVisible({
      timeout: 15_000,
    });
    const analyze = page.getByRole('button', { name: 'Analyze Progress' });
    await expect(analyze).toBeDisabled();

    await page.getByRole('combobox', { name: 'Student', exact: true }).first().click();
    await page.getByRole('option', { name: STUDENT }).click();
    await expect(analyze).toBeEnabled();
  });
});
