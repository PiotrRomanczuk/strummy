import { test, expect } from '../../fixtures';
import { adminClient, getStudentId } from '../../helpers/seed-ids';

/**
 * Student POV of the songs list: a row opens the song page, which offers the
 * "want to learn" control and no edit link.
 */

const SONG_TITLE = `E2E Panel Student Song ${process.env.TEST_WORKER_INDEX ?? '0'}`;
let seededSongId: string | null = null;

test.describe('Songs list row (student)', { tag: ['@student', '@songs'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    await getStudentId(db);
    await db.from('songs').delete().eq('title', SONG_TITLE);
    const { data: song } = await db
      .from('songs')
      .insert({ title: SONG_TITLE, author: 'E2E Artist', level: 'beginner', key: 'C' })
      .select('id')
      .single();
    seededSongId = song?.id ?? null;
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (seededSongId) await db.from('songs').delete().eq('id', seededSongId);
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('student');
  });

  test('row click opens the song page with a want-to-learn control, no edit link', async ({
    page,
  }) => {
    await page.goto(`/dashboard/songs?search=${encodeURIComponent(SONG_TITLE)}`);
    await page.waitForLoadState('networkidle');

    const rowLink = page.getByRole('link', { name: SONG_TITLE }).first();
    await expect(rowLink).toBeVisible({ timeout: 15_000 });
    await rowLink.click();
    await page.waitForURL(`**/dashboard/songs/${seededSongId}`, { timeout: 10_000 });

    await expect(page.getByRole('button', { name: /want to learn/i }).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('link', { name: 'Edit song' })).toHaveCount(0);
  });
});
