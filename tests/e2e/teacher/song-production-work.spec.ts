import { SHOW_SONG_EXTRAS } from '../../../lib/config/features';
import { test, expect } from '../../fixtures';
import { adminClient, getTeacherAccountId, getTeacherId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * Production tab of a song: the teacher plans a post and moves it to "scheduled",
 * and rates a recording and moves it to "ready to post".
 */
const RUN = Date.now();
const HOOK = `E2E Hook ${RUN}`;
const RECORDING = `E2E Recording ${RUN}`;

test.describe('Production tab — the work', { tag: ['@teacher', '@songs'] }, () => {
  test.skip(!SHOW_SONG_EXTRAS, 'Hidden with the song extras');
  let songId = '';

  test.beforeAll(async () => {
    const db = adminClient();
    songId = await insertRow(db, 'songs', {
      title: `E2E Production Song ${RUN}`,
      author: 'E2E',
      level: 'beginner',
    });
    await insertRow(db, 'song_videos', {
      song_id: songId,
      title: RECORDING,
      filename: `${RUN}.mp4`,
      mime_type: 'video/mp4',
      google_drive_file_id: `e2e-${RUN}`,
      uploaded_by: await getTeacherAccountId(db),
    });
  });

  test.afterAll(async () => {
    if (!songId) return;
    const db = adminClient();
    for (const table of ['content_posts', 'song_videos']) {
      const { error } = await db.from(table).delete().eq('song_id', songId);
      if (error) throw error;
    }
    await db.from('songs').delete().eq('id', songId);
  });

  test.beforeEach(async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto(`/dashboard/songs/${songId}?tab=production`);
    await page.waitForLoadState('networkidle');
  });

  test('a post is planned and then scheduled', async ({ page }) => {
    await page.getByRole('button', { name: 'Schedule post' }).first().click();
    const form = page.locator('form').filter({ hasText: 'Scheduled at' });
    const save = form.getByRole('button', { name: 'Schedule', exact: true });
    await expect(save).toBeDisabled();
    await form.locator('input[type="datetime-local"]').fill('2031-05-06T18:00');
    await form.locator('input[maxlength="280"]').fill(HOOK);
    await save.click();

    const post = page.getByRole('listitem').filter({ hasText: HOOK });
    await expect(post).toContainText('TikTok', { timeout: 15_000 });
    await expect(post).toContainText('Planned');

    await post.getByRole('button', { name: 'Edit' }).click();
    await form.getByRole('combobox').filter({ hasText: 'Planned' }).click();
    await page.getByRole('option', { name: 'Scheduled', exact: true }).click();
    await form.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(post).toContainText('Scheduled', { timeout: 15_000 });
  });

  test('the edit form holds what was saved', async ({ page }) => {
    test.fixme(true, 'BUG #4211: after a reload the edit form opens empty');
    await insertRow(adminClient(), 'content_posts', {
      song_id: songId,
      owner_id: await getTeacherId(adminClient()),
      platform: 'instagram',
      hook: `${HOOK} saved`,
      scheduled_at: '2031-06-06T18:00:00Z',
    });
    await page.reload();
    const post = page.getByRole('listitem').filter({ hasText: `${HOOK} saved` });
    await post.getByRole('button', { name: 'Edit' }).click();
    const form = page.locator('form').filter({ hasText: 'Scheduled at' });
    await expect(form.locator('input[maxlength="280"]')).toHaveValue(`${HOOK} saved`);
    await expect(form.getByRole('combobox').first()).toContainText('Instagram');
  });

  test('a recording is rated and becomes ready to post', async ({ page }) => {
    const recording = page.getByRole('listitem').filter({ hasText: RECORDING });
    await expect(recording).toContainText('Idea', { timeout: 15_000 });
    await recording.getByRole('button', { name: 'Quality' }).click();

    const form = page.locator('form').filter({ hasText: 'Production status' });
    await form.getByRole('checkbox', { name: 'Well lit' }).click();
    await form.getByRole('combobox').filter({ hasText: 'Idea' }).click();
    await page.getByRole('option', { name: 'Ready to post' }).click();
    await form.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(recording).toContainText('Ready to post', { timeout: 15_000 });
    await expect(recording).toContainText('Lit');
  });
});
