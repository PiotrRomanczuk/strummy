import { test, expect } from '../../fixtures';
import { waitForSongsList } from '../../helpers/songs-list';
import { adminClient } from '../../helpers/seed-ids';
import { pickSongLevel, submitSongForm } from '../../helpers/song-form';

/**
 * Songs list rows + category tabs. A row opens the song page (the slide-in
 * detail panel was removed 2026-12-16); old `?selected=<id>` links redirect
 * there too.
 */
test.describe('Songs list rows', { tag: ['@teacher', '@songs'] }, () => {
  // Titles this test created. Deleted by title with the service role in
  // afterEach, so cleanup happens whichever step failed — and as a HARD delete:
  // DELETE /api/song only soft-deletes, which left every run's song in the table.
  let createdTitles: string[] = [];

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  test.afterEach(async () => {
    if (createdTitles.length > 0) {
      const { error } = await adminClient().from('songs').delete().in('title', createdTitles);
      expect(error, `song cleanup failed: ${error?.message}`).toBeNull();
    }
    createdTitles = [];
  });

  test('row click opens the song page; an old ?selected= link redirects there', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const TITLE = `Row Link Test ${Date.now()}`;
    createdTitles.push(TITLE);

    await page.goto('/dashboard/songs/new');
    await page.waitForLoadState('networkidle');
    await page.locator('input[name="title"]').fill(TITLE);
    await page.locator('input[name="author"]').fill('Test Author');
    await pickSongLevel(page);
    await submitSongForm(page);
    await page.waitForURL(/\/dashboard\/songs\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const songUrl = page.url();
    const songId = songUrl.split('/').pop();

    await page.goto(`/dashboard/songs?search=${encodeURIComponent(TITLE)}`);
    await page.waitForLoadState('networkidle');
    const rowLink = page.getByRole('link', { name: TITLE }).first();
    await expect(rowLink).toBeVisible({ timeout: 15_000 });
    await rowLink.click();
    await page.waitForURL(songUrl, { timeout: 15_000 });

    await page.goto(`/dashboard/songs?selected=${songId}`);
    await page.waitForURL(songUrl, { timeout: 15_000 });
  });

  test('category tab filters the list to that category', async ({ page }) => {
    test.setTimeout(120_000);
    const timestamp = Date.now();
    const TITLE = `Category Tab Test ${timestamp}`;
    createdTitles.push(TITLE);
    const CATEGORY = `E2ECat${timestamp}`;

    await page.goto('/dashboard/songs/new');
    await page.waitForLoadState('networkidle');
    await page.locator('input[name="title"]').fill(TITLE);
    await page.locator('input[name="author"]').fill('Test Author');
    await pickSongLevel(page);
    await submitSongForm(page);
    await page.waitForURL(/\/dashboard\/songs\/[0-9a-f-]{36}$/, { timeout: 30_000 });
    const songUrl = page.url();

    // The detail page offers the edit link twice (header and body).
    await page.getByRole('link', { name: 'Edit song' }).first().click();
    await page.waitForURL(songUrl + '/edit', { timeout: 20_000 });
    await page.waitForLoadState('networkidle');
    await page.locator('input[name="category"]').fill(CATEGORY);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.waitForURL(/\/dashboard\/songs\/[0-9a-f-]{36}$/, { timeout: 20_000 });

    await page.goto('/dashboard/songs');
    await waitForSongsList(page);

    const tab = page.getByRole('tab', { name: new RegExp(CATEGORY) });
    await expect(tab).toBeVisible({ timeout: 15_000 });
    await tab.click();
    await page.waitForURL(new RegExp(`category=${CATEGORY}`), { timeout: 10_000 });

    await expect(page.getByRole('link', { name: TITLE }).first()).toBeVisible({
      timeout: 10_000,
    });
  });
});
