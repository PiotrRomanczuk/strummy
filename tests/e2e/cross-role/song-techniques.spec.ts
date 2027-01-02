import { SHOW_SONG_EXTRAS } from '../../../lib/config/features';
import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';
import { adminClient } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/** Playing techniques of a song: the filter of the songs list and the card on the song page. */
const RUN = Date.now();
const BENDS = `E2E Technique Bends ${RUN}`;
const SLIDES = `E2E Technique Slides ${RUN}`;

test.describe('Song techniques', { tag: ['@cross-role', '@songs'] }, () => {
  let bendsId = '';

  test.beforeAll(async () => {
    const db = adminClient();
    const song = { author: 'E2E', level: 'beginner' };
    bendsId = await insertRow(db, 'songs', { ...song, title: BENDS });
    const slidesId = await insertRow(db, 'songs', { ...song, title: SLIDES });
    const { error } = await db.from('song_techniques').insert([
      { song_id: bendsId, note_count: 200, techniques: { bend: 40 } },
      { song_id: slidesId, note_count: 200, techniques: { slide: 40 } },
    ]);
    if (error) throw error;
  });

  // The counts go with the song.
  test.afterAll(() => purgeByToken('songs', 'title', RUN));

  test('the list narrows to songs that use a technique', async ({ page, loginAs }) => {
    // The filter row; on a phone the same form sits behind "Filters".
    await page.setViewportSize({ width: 1440, height: 900 });
    await loginAs('teacher');
    await page.goto(`/dashboard/songs?search=${RUN}`);
    const listed = (title: string) => page.getByText(title).filter({ visible: true }).first();
    await expect(listed(BENDS)).toBeVisible({ timeout: 20_000 });
    await expect(listed(SLIDES)).toBeVisible();

    await page
      .getByRole('combobox', { name: 'Filter by technique' })
      .filter({ visible: true })
      .selectOption('bend');
    await expect(page).toHaveURL(/technique=bend/, { timeout: 15_000 });
    await expect(page.getByText(SLIDES)).toHaveCount(0, { timeout: 15_000 });
    await expect(listed(BENDS)).toBeVisible();
  });

  test('a student sees how much of the song a technique is', async ({ page, loginAs }) => {
    test.skip(!SHOW_SONG_EXTRAS, 'Hidden with the song extras');
    await loginAs('student');
    await page.goto(`/dashboard/songs/${bendsId}`);
    const chip = page
      .getByRole('listitem')
      .filter({ hasText: 'Bends' })
      .filter({ hasText: 'a lot' })
      .filter({ visible: true });
    await expect(chip).toBeVisible({ timeout: 15_000 });
  });
});
