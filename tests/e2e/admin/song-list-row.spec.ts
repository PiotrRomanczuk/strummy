import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';

/**
 * Admin POV of the songs list: admins share the teacher's list view
 * (`canCreate = isTeacher || isAdmin`), so a row opens the song page with
 * management links. The teacher's create flow is in
 * tests/e2e/teacher/song-list-row.spec.ts.
 */

const SONG_TITLE = `E2E Panel Admin Song ${process.env.TEST_WORKER_INDEX ?? '0'}`;
let seededSongId: string | null = null;

test.describe('Songs list row (admin)', { tag: ['@admin', '@songs'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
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
    await loginAs('admin');
  });

  test('row click opens the panel with an edit link, no want-to-learn control', async ({
    page,
  }) => {
    await page.goto(`/dashboard/songs?search=${encodeURIComponent(SONG_TITLE)}`);
    await page.waitForLoadState('networkidle');

    const rowLink = page.getByRole('link', { name: SONG_TITLE }).first();
    await expect(rowLink).toBeVisible({ timeout: 15_000 });
    await rowLink.click();
    await page.waitForURL(`**/dashboard/songs/${seededSongId}`, { timeout: 10_000 });
    // The song page offers edit twice (header button and hero action): either one is the link.
    await expect(page.getByRole('link', { name: 'Edit song' }).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('button', { name: /want to learn/i })).toHaveCount(0);
  });
});
