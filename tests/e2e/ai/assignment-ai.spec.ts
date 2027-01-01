import type { Page } from '@playwright/test';
import { test, expect } from '../../fixtures';
import { openAssignmentExtras, pickFirstAssignmentStudent } from '../../helpers/assignment-form';
import { AI_OFF_REASON, IS_AI_ENABLED } from '../../helpers/ai';

/**
 * Assignment AI
 *
 * The assignment form was rebuilt as AssignmentCreate: native <select>/<input>
 * controls (#assignment-student, #assignment-title, #assignment-notes) and the AI action
 * wrapped in [data-testid="assignment-notes-ai"]. The AI button is always rendered but
 * stays disabled until a student + title are set (duration is fixed at "1 week").
 *
 * Design v2 (2026-12-09): the draft never overwrites the brief by itself. It shows as a
 * "Suggestion" with "Insert into description"; a failed stream shows an alert instead.
 * Generation needs a reachable AI provider, so the *wiring* is checked by "either outcome
 * appears"; inserting real content is required only when E2E_AI_PROVIDER is set.
 */

const suggestion = (page: Page) => page.getByText('Suggestion', { exact: true });
const aiFailure = (page: Page) =>
  page.getByRole('alert').filter({ hasText: /could not generate/i });

test.describe('Assignment AI', { tag: ['@ai', '@assignments'] }, () => {
  test.skip(!IS_AI_ENABLED, AI_OFF_REASON);

  test.beforeEach(async ({ page, loginAs }) => {
    await loginAs('admin');
    await page.goto('/dashboard/assignments/new');
    await page.waitForLoadState('networkidle');
  });

  test('AI button is disabled before a student and title are provided', async ({ page }) => {
    const aiBtn = page.getByTestId('assignment-notes-ai').getByRole('button');
    await expect(aiBtn).toBeVisible();
    await expect(aiBtn).toBeDisabled();
  });

  test('AI button becomes enabled after selecting a student and entering a title', async ({
    page,
  }) => {
    if (!(await pickFirstAssignmentStudent(page))) {
      test.skip(true, 'No seeded students available');
      return;
    }
    await openAssignmentExtras(page);
    await page.fill('#assignment-title', 'Barre Chord Practice');

    const aiBtn = page.getByTestId('assignment-notes-ai').getByRole('button');
    await expect(aiBtn).toBeEnabled({ timeout: 5_000 });
  });

  test('AI button triggers generation', async ({ page }) => {
    test.slow();

    if (!(await pickFirstAssignmentStudent(page))) {
      test.skip(true, 'No seeded students available');
      return;
    }
    await openAssignmentExtras(page);
    await page.fill('#assignment-title', 'Scale Exercises');

    const aiBtn = page.getByTestId('assignment-notes-ai').getByRole('button');
    await expect(aiBtn).toBeEnabled({ timeout: 5_000 });
    await aiBtn.click();

    // Either a suggestion or the failure alert proves the click started a generation.
    await expect(suggestion(page).or(aiFailure(page))).toBeVisible({ timeout: 60_000 });
  });

  test('generated content populates the brief field', async ({ page }) => {
    test.slow();

    if (!(await pickFirstAssignmentStudent(page))) {
      test.skip(true, 'No seeded students available');
      return;
    }
    await openAssignmentExtras(page);
    await page.fill('#assignment-title', 'Rhythm Training');

    const aiBtn = page.getByTestId('assignment-notes-ai').getByRole('button');
    await expect(aiBtn).toBeEnabled({ timeout: 5_000 });
    await aiBtn.click();

    await expect(suggestion(page).or(aiFailure(page))).toBeVisible({ timeout: 60_000 });
    if (await aiFailure(page).isVisible()) {
      expect(
        process.env.E2E_AI_PROVIDER,
        'AI provider configured but generation failed'
      ).toBeFalsy();
      test.skip(true, 'No reachable AI provider: nothing to insert');
      return;
    }

    const insert = page.getByRole('button', { name: 'Insert into description' });
    await expect(insert).toBeVisible({ timeout: 60_000 });
    await insert.click();
    await expect(page.locator('#assignment-notes')).not.toHaveValue('');
  });
});
