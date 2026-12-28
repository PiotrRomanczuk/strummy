import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * Song detail — "Chords & structure" / "Lyrics" content tabs. Not
 * role-gated (every viewer sees the same switcher), so this checks it works
 * from both a staff and a non-staff point of view rather than repeating the
 * same assertion for every role.
 */

let songId: string | null = null;

test.describe('Song detail — content tabs', { tag: ['@songs'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    // The oldest published song: a student cannot open a draft, and another spec may delete a new one.
    const { data } = await db
      .from('songs')
      .select('id')
      .is('deleted_at', null)
      .not('is_draft', 'is', true)
      .order('created_at')
      .limit(1)
      .single();
    songId = data?.id ?? null;
  });

  test('teacher can switch between Chords & structure and Lyrics', async ({ page, loginAs }) => {
    test.skip(!songId, 'No song available to seed from');
    await loginAs('teacher');

    await page.goto(`/dashboard/songs/${songId}`);
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByRole('tab', { name: /chords & structure/i, selected: true })
    ).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('tab', { name: /^lyrics$/i }).click();
    await expect(page.getByRole('tab', { name: /^lyrics$/i, selected: true })).toBeVisible();
  });

  test('student can switch between Chords & structure and Lyrics', async ({ page, loginAs }) => {
    test.skip(!songId, 'No song available to seed from');
    await loginAs('student');

    await page.goto(`/dashboard/songs/${songId}`);
    await page.waitForLoadState('networkidle');

    await expect(
      page.getByRole('tab', { name: /chords & structure/i, selected: true })
    ).toBeVisible({
      timeout: 15_000,
    });

    await page.getByRole('tab', { name: /^lyrics$/i }).click();
    await expect(page.getByRole('tab', { name: /^lyrics$/i, selected: true })).toBeVisible();
  });
});

test.describe('Song detail — what the tabs hold', { tag: ['@songs'] }, () => {
  const run = Date.now();
  let ownSongId = '';

  test.beforeAll(async () => {
    ownSongId = await insertRow(adminClient(), 'songs', {
      title: `E2E Song Content ${run}`,
      author: 'E2E',
      level: 'beginner',
      chords: 'Em G',
      lyrics_with_chords: `[Verse 1]\nEm      G\nFirst line ${run}`,
      tab_notation: `[Riff]\ne|--0--3--${run}--|`,
    });
  });

  test.afterAll(async () => {
    if (ownSongId) await adminClient().from('songs').delete().eq('id', ownSongId);
  });

  test('a student reads the chord shapes, the lyrics and the tablature', async ({
    page,
    loginAs,
  }) => {
    await loginAs('student');
    await page.goto(`/dashboard/songs/${ownSongId}`);
    await page.waitForLoadState('networkidle');

    const panel = page.getByRole('tabpanel');
    for (const chord of ['Em', 'G']) {
      const shape = panel.getByText(chord, { exact: true }).first().locator('..').locator('svg');
      await expect(shape).toBeVisible({ timeout: 15_000 });
    }

    await page.getByRole('tab', { name: 'Lyrics', exact: true }).click();
    await expect(panel.getByText('Verse 1', { exact: true })).toBeVisible();
    await expect(panel.getByText(`First line ${run}`)).toBeVisible();

    await page.getByRole('tab', { name: 'Tabs', exact: true }).click();
    await expect(panel.getByText(new RegExp(`e\\|--0--3--${run}`))).toBeVisible();
  });
});
