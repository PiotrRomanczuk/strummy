import { test, expect } from '../../fixtures';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';
import { purgeByToken } from '../../helpers/purge';
import { submitSongsSearch } from '../../helpers/songs-list';

/**
 * Teacher deletes a song from its page (SongHero.DeleteDialog).
 *
 *  D1 — confirm → lands on the list, the song is gone from it, and the row is
 *       kept with `deleted_at` set (a soft delete, restorable by an admin).
 *  D2 — a song on a SCHEDULED lesson is refused: the error is shown in the
 *       dialog and the song stays in the library.
 *
 * (The CRUD lifecycle in songs-crud.spec.ts also deletes once; it never looked
 * at the row afterwards and has no refusal case.)
 */

const token = Date.now();
const FREE_TITLE = `E2E Delete Free ${token}`;
const BOUND_TITLE = `E2E Delete Bound ${token}`;

let freeId = '';
let boundId = '';
let lessonId = '';

test.describe.configure({ mode: 'serial' });

test.describe('Teacher song delete', { tag: ['@teacher', '@songs'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    const teacherId = await getTeacherId(db);
    const studentId = await getStudentId(db);

    const { data: songs, error } = await db
      .from('songs')
      .insert([
        { title: FREE_TITLE, author: 'E2E', level: 'beginner', created_by: teacherId },
        { title: BOUND_TITLE, author: 'E2E', level: 'beginner', created_by: teacherId },
      ])
      .select('id, title');
    expect(error, `song seed failed: ${error?.message}`).toBeNull();
    freeId = songs!.find((s) => s.title === FREE_TITLE)!.id;
    boundId = songs!.find((s) => s.title === BOUND_TITLE)!.id;

    const { data: lesson, error: lessonError } = await db
      .from('lessons')
      .insert({
        teacher_id: teacherId,
        student_id: studentId,
        title: `E2E Delete Lesson ${token}`,
        scheduled_at: '2027-03-15T10:00:00Z',
        status: 'SCHEDULED',
      })
      .select('id')
      .single();
    expect(lessonError, `lesson seed failed: ${lessonError?.message}`).toBeNull();
    lessonId = lesson!.id;

    const { error: lsError } = await db
      .from('lesson_songs')
      .insert({ lesson_id: lessonId, song_id: boundId, status: 'to_learn' });
    expect(lsError, `lesson_songs seed failed: ${lsError?.message}`).toBeNull();
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (lessonId) {
      await db.from('lesson_songs').delete().eq('lesson_id', lessonId);
      await db.from('lessons').delete().eq('id', lessonId);
    }
    // The delete is soft: the rows themselves go here.
    await purgeByToken('songs', 'title', token);
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  test('D1 confirming removes the song from the list and keeps a soft-deleted row', async ({
    page,
  }) => {
    await page.goto(`/dashboard/songs/${freeId}`);
    await expect(page.getByRole('heading', { name: FREE_TITLE }).first()).toBeVisible({
      timeout: 20_000,
    });

    await page.getByTestId('song-more-menu').click();
    await page.getByRole('menuitem', { name: 'Delete song' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('delete-confirm-button').click();

    await page.waitForURL(/\/dashboard\/songs(\?.*)?$/, { timeout: 20_000 });
    await submitSongsSearch(page, FREE_TITLE);
    await expect(page.getByRole('link', { name: FREE_TITLE })).toHaveCount(0, { timeout: 10_000 });

    const { data, error } = await adminClient()
      .from('songs')
      .select('id, deleted_at')
      .eq('id', freeId)
      .single();
    expect(error).toBeNull();
    expect(data?.deleted_at).not.toBeNull();
  });

  test('D2 a song on a scheduled lesson is refused and stays in the library', async ({ page }) => {
    await page.goto(`/dashboard/songs/${boundId}`);
    await expect(page.getByRole('heading', { name: BOUND_TITLE }).first()).toBeVisible({
      timeout: 20_000,
    });

    await page.getByTestId('song-more-menu').click();
    await page.getByRole('menuitem', { name: 'Delete song' }).click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toBeVisible();
    await dialog.getByTestId('delete-confirm-button').click();

    await expect(dialog.getByRole('alert')).toContainText(/scheduled lesson uses this song/i, {
      timeout: 15_000,
    });
    await expect(page).toHaveURL(new RegExp(`/dashboard/songs/${boundId}$`));

    const { data } = await adminClient()
      .from('songs')
      .select('deleted_at')
      .eq('id', boundId)
      .single();
    expect(data?.deleted_at).toBeNull();
  });
});
