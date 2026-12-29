import { test, expect } from '../../fixtures';
import { adminClient, getStudentId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * The teacher's own recordings on the song page: the teacher adds a link, a
 * student who has the song opens it, and the teacher removes it again. A song
 * the student does not have shows them no recording. TikTok links only: a
 * YouTube one would load its player from outside.
 */
const RUN = Date.now();
const GIVEN_LINK = `https://www.tiktok.com/@strummy/video/${RUN}1`;
const OTHER_LINK = `https://www.tiktok.com/@strummy/video/${RUN}2`;

test.describe("A song's recordings", { tag: ['@songs'] }, () => {
  test.describe.configure({ mode: 'serial' });
  let givenSong = '';
  let otherSong = '';

  test.beforeAll(async () => {
    const db = adminClient();
    const song = (name: string) =>
      insertRow(db, 'songs', {
        title: `E2E Recordings ${name} ${RUN}`,
        author: 'E2E',
        level: 'beginner',
      });
    givenSong = await song('Given');
    otherSong = await song('Other');
    await insertRow(db, 'student_repertoire', {
      song_id: givenSong,
      student_id: await getStudentId(db),
    });
    await insertRow(db, 'song_recordings', { song_id: otherSong, kind: 'full', url: OTHER_LINK });
  });

  test.afterAll(async () => {
    // The recordings and the repertoire row go with their song.
    const ids = [givenSong, otherSong].filter(Boolean);
    const { error } = await adminClient().from('songs').delete().in('id', ids);
    if (error) throw error;
  });

  test('a teacher adds a link and a wrong one is refused', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto(`/dashboard/songs/${givenSong}`);
    await page.waitForLoadState('networkidle');
    await expect(page.getByText('No recordings yet.')).toBeVisible({ timeout: 15_000 });

    await page.getByRole('button', { name: '+ Add', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add a recording' });
    const link = dialog.getByLabel('Link to YouTube or TikTok');
    await link.fill('https://example.com/video');
    await dialog.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('not a link to one video');

    await link.fill(GIVEN_LINK);
    await dialog.getByRole('combobox', { name: 'What it shows' }).click();
    await page.getByRole('option', { name: 'Slow' }).click();
    await dialog.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(dialog).toBeHidden({ timeout: 15_000 });
    await expect(page.getByRole('link', { name: 'Open on TikTok: Slow' })).toBeVisible();
  });

  test('a student sees it on their song, and nothing on a song they do not have', async ({
    page,
    loginAs,
  }) => {
    await loginAs('student');
    await page.goto(`/dashboard/songs/${givenSong}`);
    await expect(page.getByRole('link', { name: 'Open on TikTok: Slow' })).toHaveAttribute(
      'href',
      GIVEN_LINK,
      { timeout: 15_000 }
    );
    await expect(page.getByRole('button', { name: 'Delete recording: Slow' })).toHaveCount(0);

    await page.goto(`/dashboard/songs/${otherSong}`);
    await expect(
      page.getByRole('heading', { name: `E2E Recordings Other ${RUN}` }).first()
    ).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    await expect(page.getByText("Teacher's recordings")).toHaveCount(0);
    await expect(page.locator(`a[href="${OTHER_LINK}"]`)).toHaveCount(0);
  });

  test('the teacher removes the link', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto(`/dashboard/songs/${givenSong}`);
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Delete recording: Slow' }).click();
    await page
      .getByRole('group', { name: /Delete this link/ })
      .getByRole('button', { name: 'Delete', exact: true })
      .click();
    await expect(page.getByText('No recordings yet.')).toBeVisible({ timeout: 15_000 });
  });
});
