import { test, expect } from '../../fixtures';
import { adminClient, getAdminId, getStudentId } from '../../helpers/seed-ids';
import { purgeByToken } from '../../helpers/purge';
import { insertRow } from '../../helpers/seed-rows';

/**
 * Song of the week — the student's side.
 *
 * Journey: an admin has picked a song → the student's dashboard shows it →
 * "Add to Repertoire" turns into the "added" state → the song is in the
 * student's repertoire (database row and the repertoire page).
 *
 * The app shows the one active pick, a shared row, so the spec
 * remembers the real active picks of all categories and gives them back in `afterAll`.
 */

const token = Date.now();
const SONG_TITLE = `E2E SOTW ${token}`;
const MESSAGE = `E2E pick message ${token}`;
const NEXT_TITLE = `E2E SOTW Next ${token}`;
const NEXT_MESSAGE = `E2E next pick message ${token}`;

let songId = '';
let nextSongId = '';
let studentId = '';
let previouslyActive: string[] = [];

test.describe.configure({ mode: 'serial' });

test.describe('Student song of the week', { tag: ['@student', '@songs'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    studentId = await getStudentId(db);
    const adminId = await getAdminId(db);

    const { data: song, error: songError } = await db
      .from('songs')
      .insert({ title: SONG_TITLE, author: 'E2E Artist', level: 'beginner' })
      .select('id')
      .single();
    expect(songError, `song seed failed: ${songError?.message}`).toBeNull();
    songId = song!.id;
    nextSongId = await insertRow(db, 'songs', {
      title: NEXT_TITLE,
      author: 'E2E Artist',
      level: 'beginner',
    });

    // The service role is not an admin session, so `set_song_of_the_week` would
    // refuse it: do what the RPC does, by hand — retire the live pick, add ours.
    // All categories, like the RPC: the app expects one live pick in total, and
    // S3 picks in the UI, which retires every category again.
    const { data: active, error: activeError } = await db
      .from('song_of_the_week')
      .select('id')
      .eq('is_active', true);
    expect(activeError, `reading the live picks failed: ${activeError?.message}`).toBeNull();
    previouslyActive = (active ?? []).map((row) => row.id);
    if (previouslyActive.length > 0) {
      const { error } = await db
        .from('song_of_the_week')
        .update({ is_active: false })
        .in('id', previouslyActive);
      expect(error, `retiring the live pick failed: ${error?.message}`).toBeNull();
    }
    const { error: pickError } = await db.from('song_of_the_week').insert({
      song_id: songId,
      selected_by: adminId,
      teacher_message: MESSAGE,
      is_active: true,
    });
    expect(pickError, `pick seed failed: ${pickError?.message}`).toBeNull();
  });

  test.afterAll(async () => {
    const db = adminClient();
    // The dev stack is shared: a failed restore would silently leave the real pick off.
    const failures: string[] = [];
    const check = (step: string, error: { message: string } | null) => {
      if (error) failures.push(`${step}: ${error.message}`);
    };
    if (songId) {
      check(
        'repertoire',
        (await db.from('student_repertoire').delete().eq('song_id', songId)).error
      );
      check(
        'pick',
        (
          await db
            .from('song_of_the_week')
            .delete()
            .in('song_id', nextSongId ? [songId, nextSongId] : [songId])
        ).error
      );
    }
    if (previouslyActive.length > 0) {
      const restored = await db
        .from('song_of_the_week')
        .update({ is_active: true })
        .in('id', previouslyActive);
      check('restoring the previous picks', restored.error);
    }
    await purgeByToken('songs', 'title', token);
    expect(failures, 'song-of-the-week cleanup').toEqual([]);
  });

  test('S1 the pick is on the dashboard and one tap puts it in the repertoire', async ({
    page,
    loginAs,
  }) => {
    await loginAs('student');
    await page.goto('/dashboard');

    const card = page.locator('a', { hasText: SONG_TITLE }).first();
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(MESSAGE)).toBeVisible();

    await page.getByRole('button', { name: /add to repertoire/i }).click();

    const added = page.getByRole('button', { name: /added to repertoire/i });
    await expect(added).toBeVisible({ timeout: 15_000 });
    await expect(added).toBeDisabled();

    const { data, error } = await adminClient()
      .from('student_repertoire')
      .select('id')
      .eq('student_id', studentId)
      .eq('song_id', songId);
    expect(error).toBeNull();
    expect(data ?? []).toHaveLength(1);
  });

  test('S2 the song shows up in the repertoire page', async ({ page, loginAs }) => {
    await loginAs('student');
    await page.goto('/dashboard/repertoire');
    await expect(page.getByText(SONG_TITLE).first()).toBeVisible({ timeout: 20_000 });
  });

  // Here and not in `admin/`: the pick is one shared row, so only one spec may change it.
  test('S3 an admin picks another song and the student sees that one', async ({
    page,
    loginAs,
  }) => {
    await loginAs('admin');
    await page.goto(`/dashboard/songs/${nextSongId}`);
    await page.waitForLoadState('networkidle');
    await page.getByTestId('song-more-menu').filter({ visible: true }).click();
    await page.getByRole('menuitem', { name: 'Set as Song of the Week' }).click();
    // By label, not inside `dialog`: on a phone this window has no dialog role (OpenProject #4205).
    const message = page.getByLabel('Teacher Message');
    await message.fill(NEXT_MESSAGE);
    // The date is marked optional, but the form refuses to save without it (OpenProject #4204).
    await page.getByLabel(/Active Until/).fill('2031-12-31');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(message).toHaveCount(0, { timeout: 15_000 });

    await loginAs('student');
    await page.goto('/dashboard');
    await expect(page.getByText(NEXT_MESSAGE)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(MESSAGE, { exact: true })).toHaveCount(0);
  });
});
