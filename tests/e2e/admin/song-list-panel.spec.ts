import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';

/**
 * Admin POV of the songs list slide-in panel — admins share the teacher's
 * list view (`canCreate = isTeacher || isAdmin`), so this just confirms the
 * panel opens and offers management links rather than re-testing every field
 * already covered by tests/e2e/teacher/song-list-panel.spec.ts.
 */

const SONG_TITLE = `E2E Panel Admin Song ${process.env.TEST_WORKER_INDEX ?? '0'}`;
let seededSongId: string | null = null;

test.describe('Songs List Panel (admin)', { tag: ['@admin', '@songs'] }, () => {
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
    await page.waitForURL(new RegExp(`selected=${seededSongId}`), { timeout: 10_000 });

    await page.getByRole('link', { name: 'Open full page' }).click();
    await page.waitForURL(/\/dashboard\/songs\/[0-9a-f-]{36}$/, { timeout: 10_000 });
    // The song page offers edit twice (header button and hero action): either one is the link.
    await expect(page.getByRole('link', { name: 'Edit song' }).first()).toBeVisible({
      timeout: 10_000,
    });
    await expect(page.getByRole('button', { name: /want to learn/i })).toHaveCount(0);
  });
});
