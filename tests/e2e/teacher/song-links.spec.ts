import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';
import { adminClient, getTeacherId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * The queue of songs without a recording: a teacher pastes a YouTube link, or
 * files the entry as one that has none, and can take that back.
 */
const RUN = Date.now();
const LINK = 'https://www.youtube.com/watch?v=Y7C21yNsw2g';

test.describe('Songs without a recording', { tag: ['@teacher', '@songs'] }, () => {
  /** The queue is by title, a page at a time: "0…" puts the song on the first page. */
  const seedSong = async (name: string) => {
    const db = adminClient();
    return insertRow(db, 'songs', {
      title: `0 E2E ${name} ${RUN}`,
      author: 'E2E',
      level: 'beginner',
      created_by: await getTeacherId(db),
    });
  };

  const songOf = async (id: string) => {
    const { data, error } = await adminClient()
      .from('songs')
      .select('youtube_url, category')
      .eq('id', id)
      .single();
    if (error) throw error;
    return data;
  };

  test.afterAll(() => purgeByToken('songs', 'title', RUN));

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  test('a YouTube link is saved, any other address is refused', async ({ page }) => {
    const id = await seedSong('Paste Link');
    await page.goto('/dashboard/songs/links');
    await page.waitForLoadState('networkidle');
    const row = page.getByTestId('song-link-row').filter({ hasText: `Paste Link ${RUN}` });

    await row.getByRole('textbox').fill('https://example.com/watch?v=abc');
    await row.locator('button[type="submit"]').click();
    await expect(row.getByRole('alert')).toBeVisible();
    expect((await songOf(id)).youtube_url).toBeNull();

    await row.getByRole('textbox').fill(LINK);
    await row.locator('button[type="submit"]').click();
    await expect(page.getByText(`Saved the link for “0 E2E Paste Link ${RUN}”.`)).toBeVisible({
      timeout: 15_000,
    });
    await expect(row).toHaveCount(0);
    expect((await songOf(id)).youtube_url).toBe(LINK);
  });

  test('an exercise leaves the queue and comes back with Undo', async ({ page }) => {
    const id = await seedSong('No Recording');
    await page.goto('/dashboard/songs/links');
    await page.waitForLoadState('networkidle');
    const row = page.getByTestId('song-link-row').filter({ hasText: `No Recording ${RUN}` });

    await row.getByRole('button', { name: 'It is an exercise' }).click();
    await expect(row).toHaveCount(0, { timeout: 15_000 });
    expect((await songOf(id)).category).toBe('Ćwiczenia');

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(row).toBeVisible({ timeout: 15_000 });
    expect((await songOf(id)).category).toBeNull();
  });
});
