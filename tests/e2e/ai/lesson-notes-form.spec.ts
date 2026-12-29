import { test, expect } from '../../fixtures';
import { pickFirstLessonSong, pickLessonStudent } from '../../helpers/lesson-form';
import { AI_OFF_REASON, IS_AI_ENABLED } from '../../helpers/ai';

/**
 * Lesson Notes AI — form (re-wired).
 *
 * Verifies the `lesson-notes-assistant` agent end-to-end through the
 * lesson form: selecting a student + song + title enables the "Generate Lesson
 * Notes" button; clicking it streams agent output into the notes textarea.
 *
 * Run locally against the local Gemma backend (AI_PROVIDER=ollama). In CI / when
 * no AI backend is available, the generation assertion is allowed to surface an
 * inline error instead — the test still verifies the button wiring.
 */
// Retried once on purpose. This spec calls a live LLM, and under full-suite
// load the provider throttles: the stream returns a near-empty completion that
// passes every wiring assertion and then fails on length. It passes in
// isolation every time. A retry absorbs the throttle without weakening the
// assertion to the point where a genuine stub would slip through.
test.describe.configure({ retries: 1 });

test.describe('Lesson Notes AI (form)', { tag: ['@ai', '@lessons'] }, () => {
  test.skip(!IS_AI_ENABLED, AI_OFF_REASON);

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('admin');
  });

  test('AI button enables and streams notes for a student + song + title', async ({ page }) => {
    test.setTimeout(150_000);
    await page.goto('/dashboard/lessons/new');
    await page.waitForLoadState('networkidle');

    // Pick a student pill and the first song card.
    test.skip(
      (await page.getByTestId('student-pill').count()) === 0,
      'No seeded students available'
    );
    await pickLessonStudent(page);
    test.skip(!(await pickFirstLessonSong(page)), 'No seeded songs available');

    await page.locator('#lesson-title').fill('Barre chords practice');

    const aiBtn = page.getByRole('button', { name: /generate lesson notes/i });
    await expect(aiBtn).toBeEnabled({ timeout: 10_000 });
    await aiBtn.click();

    // The agent streams into the controlled notes textarea. Allow generous time
    // for the local 12B model.
    await expect(page.locator('#lesson-notes')).not.toHaveValue('', { timeout: 120_000 });
    // The field fills chunk by chunk. Reading it right after the first chunk
    // raced the stream (a run saw 9 characters), so wait for it to settle:
    // past 40 characters, or an error message from the provider.
    await expect
      .poll(
        async () => {
          const value = (await page.locator('#lesson-notes').inputValue()).trim();
          return /^Error generating/i.test(value) || value.length > 40;
        },
        { timeout: 120_000 }
      )
      .toBe(true);
    const notes = await page.locator('#lesson-notes').inputValue();

    // A third party being down is not a regression in this app. The wiring —
    // button enabled, request issued, response streamed back into the field —
    // is what this test owns, and the error path exercises all of it. Skip
    // rather than fail so an OpenRouter outage cannot redden the suite.
    test.skip(
      /^Error generating/i.test(notes),
      `AI provider unavailable, so only the error path could be exercised: ${notes.slice(0, 80)}`
    );

    expect(notes.trim().length).toBeGreaterThan(40);
  });
});
