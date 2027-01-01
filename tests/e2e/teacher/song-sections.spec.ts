import { test, expect } from '../../fixtures';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';
import { purgeByToken } from '../../helpers/purge';

/**
 * Song sections: staff-written structure of a song (verse, chorus …).
 *
 *  SS1 — a teacher adds a section from the song page ("+ Add Section" →
 *        dialog) and sees it there.
 *  SS2 — a student who has the song in their repertoire sees the song page
 *        without the sections card: it is a staff card (`canSeeProduction`),
 *        so the student has neither the section nor any control to edit it.
 */

const token = Date.now();
const TITLE = `E2E Sections ${token}`;
const LYRICS = `Section lyric ${token}`;

let songId = '';

test.describe.configure({ mode: 'serial' });

test.describe('Song sections', { tag: ['@teacher', '@cross-role', '@songs'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    const { data, error } = await db
      .from('songs')
      .insert({
        title: TITLE,
        author: 'E2E',
        level: 'beginner',
        is_draft: false,
        created_by: await getTeacherId(db),
      })
      .select('id')
      .single();
    expect(error, `song seed failed: ${error?.message}`).toBeNull();
    songId = data!.id;

    const { error: repError } = await db.from('student_repertoire').insert({
      student_id: await getStudentId(db),
      song_id: songId,
      current_status: 'to_learn',
      assigned_by: await getTeacherId(db),
      is_active: true,
      priority: 'normal',
    });
    expect(repError, `repertoire seed failed: ${repError?.message}`).toBeNull();
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (songId) {
      await db.from('song_sections').delete().eq('song_id', songId);
      await db.from('student_repertoire').delete().eq('song_id', songId);
      await db.from('song_status_history').delete().eq('song_id', songId);
    }
    await purgeByToken('songs', 'title', token);
  });

  test('SS1 a teacher adds a section and sees it on the song page', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto(`/dashboard/songs/${songId}`);

    await page.getByTestId('add-section-button').click();
    const dialog = page.getByTestId('song-section-modal');
    await dialog.getByLabel('Chords').fill('Am F C G');
    await dialog.getByLabel('Lyrics').fill(LYRICS);
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(dialog).toBeHidden({ timeout: 20_000 });
    const card = page.getByTestId('song-sections');
    await expect(card.getByText(LYRICS)).toBeVisible({ timeout: 20_000 });
    await expect(card.getByText('Am', { exact: true })).toBeVisible();
    await expect(card.getByTestId('edit-section-button')).toHaveCount(1);

    const { data } = await adminClient().from('song_sections').select('id').eq('song_id', songId);
    expect(data).toHaveLength(1);
  });

  test('SS2 a student sees the song but neither the section nor a way to edit it', async ({
    page,
    loginAs,
  }) => {
    await loginAs('student');
    await page.goto(`/dashboard/songs/${songId}`);

    await expect(page.getByRole('heading', { name: TITLE }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByTestId('song-sections')).toHaveCount(0);
    await expect(page.getByTestId('add-section-button')).toHaveCount(0);
    await expect(page.getByTestId('edit-section-button')).toHaveCount(0);
    await expect(page.getByText(LYRICS)).toHaveCount(0);
  });
});
