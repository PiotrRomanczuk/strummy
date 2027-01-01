import { test, expect } from '../../fixtures';
import { createOwnAccount, signInOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { purgeAccountsByToken } from '../../helpers/purge';
import { adminClient } from '../../helpers/seed-ids';

/** A round of the chord quiz is saved and shows up as the student's progress. */
const RUN = Date.now();

test.describe('Chord quiz history', { tag: ['@student', '@skills'] }, () => {
  let student: OwnAccount;

  test.beforeAll(async () => {
    student = await createOwnAccount(RUN, 'quizhistory', { is_student: true });
  });

  test.afterAll(() => purgeAccountsByToken(RUN));

  test('a finished round is counted', async ({ page }) => {
    test.setTimeout(120_000);
    await signInOwnAccount(page, student);
    await page.goto('/dashboard/skills/history');
    await expect(page.getByText('Play a round to start your history.')).toBeVisible({
      timeout: 15_000,
    });

    await page.goto('/dashboard/skills/chord-quiz');
    await page.waitForLoadState('networkidle');
    const choice = page.getByTestId('quiz-choice').first();
    const done = page.getByText('Session complete');
    // Always the first answer. The round ends after ten questions, or sooner:
    // five wrong answers use up the hearts.
    for (let question = 1; question <= 10; question++) {
      await choice.or(done).first().waitFor({ timeout: 15_000 });
      if (await done.isVisible()) break;
      await choice.click();
      await page.getByRole('button', { name: /next question|see results/i }).click();
    }
    await expect(done).toBeVisible({ timeout: 15_000 });

    const saved = async () => {
      const { data, error } = await adminClient()
        .from('chord_quiz_attempts')
        .select('is_correct')
        .eq('student_id', student.profileId);
      if (error) throw error;
      return data;
    };
    await expect.poll(async () => (await saved()).length, { timeout: 15_000 }).toBeGreaterThan(0);
    const answers = await saved();
    const correct = answers.filter((row) => row.is_correct).length;
    const accuracy = Math.round((correct / answers.length) * 100);

    await page.goto('/dashboard/skills/history');
    await expect(page.getByText(`last 30 days · ${accuracy}% accuracy`)).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Play a round to start your history.')).toHaveCount(0);
  });
});
