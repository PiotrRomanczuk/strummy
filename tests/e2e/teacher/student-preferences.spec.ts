import { test, expect } from '../../fixtures';
import { adminClient, getStudentId } from '../../helpers/seed-ids';
import { isPhoneViewport } from '../../helpers/viewport';

/**
 * IDA-4 (docs/app-blueprint/01-identity-access.md, Tranche 3) — surface
 * onboarding preferences to the teacher.
 *
 * The about-line is stitched from TWO tables since migration 20260727120000
 * ("skill_level single source"): `profiles.skill_level` plus the
 * onboarding-owned `user_preferences.goals` / `.learning_style`. Seeding
 * skill_level into user_preferences — as this spec used to — now fails with
 * PGRST204, the column having moved.
 */

let studentId: string;

/** Clear both halves; the line renders when EITHER source has something. */
async function clearPreferences(db: ReturnType<typeof adminClient>, id: string): Promise<void> {
  await db.from('user_preferences').delete().eq('profile_id', id);
  await db.from('profiles').update({ skill_level: null }).eq('id', id);
}

test.describe('Student detail — About this student', { tag: ['@teacher'] }, () => {
  // Both tests write the same student's preferences row; in parallel they race.
  test.describe.configure({ mode: 'serial' });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  // Also when a test fails half-way: the student is shared.
  test.afterEach(async () => {
    if (studentId) await clearPreferences(adminClient(), studentId);
  });

  test('a student who completed onboarding shows their skill level + goals', async ({ page }) => {
    test.skip(isPhoneViewport(page), 'A phone shows only the instrument and the level here');
    const db = adminClient();
    studentId = await getStudentId(db);

    await clearPreferences(db, studentId);

    const { error: profileError } = await db
      .from('profiles')
      .update({ skill_level: 'advanced' })
      .eq('id', studentId);
    expect(profileError, 'skill_level lives on profiles').toBeNull();

    const { error } = await db.from('user_preferences').insert({
      profile_id: studentId,
      goals: ['classics', 'theory'],
      learning_style: ['visual'],
      instrument_preference: ['acoustic', 'electric'],
    });
    expect(error).toBeNull();

    await page.goto(`/dashboard/users/${studentId}`);
    await page.waitForLoadState('networkidle');

    const aboutLine = page.getByTestId('student-about-line');
    await expect(aboutLine).toBeVisible({ timeout: 15_000 });
    // The level sits in the header meta line ("… · advanced"), the rest below it.
    await expect(page.getByText(/· advanced|^advanced$/i).first()).toBeVisible();
    // Onboarding stores keys; the teacher must read prose, not 'classics' or 'acoustic'.
    await expect(aboutLine).toContainText('Learn classic songs');
    await expect(aboutLine).toContainText('Understand theory');
    await expect(aboutLine).toContainText('Acoustic (steel-string)');
    await expect(aboutLine).toContainText('Electric');
  });

  test('a student without a preferences row renders no empty section', async ({ page }) => {
    const db = adminClient();
    studentId = await getStudentId(db);
    // Must clear profiles.skill_level too — leaving it set (e.g. by the test
    // above) is enough on its own to render the line.
    await clearPreferences(db, studentId);

    await page.goto(`/dashboard/users/${studentId}`);
    await page.waitForLoadState('networkidle');

    await expect(page.getByTestId('student-about-line')).toHaveCount(0);
  });
});
