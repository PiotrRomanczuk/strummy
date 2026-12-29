import { test, expect } from '../../fixtures';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';
import { isPhoneViewport } from '../../helpers/viewport';

/**
 * Lesson Song Display E2E Tests (A4.3)
 *
 * Journeys tested:
 *  A4.3 — Lesson detail shows assigned songs in the Repertoire section
 *
 * NOTE: The teacher's lesson detail (`LessonDetail`) renders
 * songs as read-only links in a "REPERTOIRE" card — there is no status-select
 * or `data-testid="lesson-songs-section"` on this view. Status can be changed
 * by the teacher via a dedicated song-management flow (not the lesson detail).
 * This spec tests what IS present: the lesson loads and the assigned song appears.
 */

// Resolved/created at runtime — these were hard-coded UUIDs that exist in no
// environment, so the seeds failed silently and the assertions had nothing to find.
let TEACHER_ID = '';
let STUDENT_ID = '';
let SONG_ID = '';

// Unique per worker so parallel workers don't delete each other's song.
const SONG_TITLE = `E2E Lesson Song Status ${process.env.TEST_WORKER_INDEX ?? '0'}`;

let lessonId: string | null = null;
let lessonSongId: string | null = null;

test.describe.configure({ mode: 'serial' });

test.describe('Lesson Song Display', { tag: ['@teacher', '@lessons'] }, () => {
  test.beforeAll(async () => {
    const db = adminClient();
    TEACHER_ID = await getTeacherId(db);
    STUDENT_ID = await getStudentId(db);

    await db.from('songs').delete().eq('title', SONG_TITLE);
    const { data: song, error: songError } = await db
      .from('songs')
      .insert({ title: SONG_TITLE, author: 'E2E Artist', level: 'beginner', key: 'C' })
      .select('id')
      .single();
    expect(songError, `song seed failed: ${songError?.message}`).toBeNull();
    SONG_ID = song!.id;

    const { data: lesson, error: lessonError } = await db
      .from('lessons')
      .insert({
        teacher_id: TEACHER_ID,
        student_id: STUDENT_ID,
        title: `E2E Song Status Test Lesson`,
        scheduled_at: '2026-08-01T10:00:00Z',
        status: 'SCHEDULED',
      })
      .select('id')
      .single();
    expect(lessonError, `lesson seed failed: ${lessonError?.message}`).toBeNull();
    lessonId = lesson!.id;

    const { data: ls, error: lsError } = await db
      .from('lesson_songs')
      .insert({
        lesson_id: lessonId,
        song_id: SONG_ID,
        status: 'to_learn',
      })
      .select('id')
      .single();
    expect(lsError, `lesson_songs seed failed: ${lsError?.message}`).toBeNull();
    lessonSongId = ls!.id;
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (lessonSongId) await db.from('lesson_songs').delete().eq('id', lessonSongId);
    if (lessonId) await db.from('lessons').delete().eq('id', lessonId);
    if (SONG_ID) await db.from('songs').delete().eq('id', SONG_ID);
  });

  test.beforeEach(async ({ loginAs }) => {
    await loginAs('teacher');
  });

  test('A4.3 lesson detail loads and assigned song appears in Repertoire section', async ({
    page,
  }) => {
    if (!lessonId) test.skip(true, 'Lesson not created in beforeAll');

    await page.goto(`/dashboard/lessons/${lessonId}`);
    await page.waitForLoadState('networkidle');

    // Lesson page loads (title or heading visible)
    // Phone and desktop compositions both render; only one is visible.
    await expect(
      page.locator('text=/E2E Song Status Test Lesson/i').filter({ visible: true }).first()
    ).toBeVisible({
      timeout: 15_000,
    });

    // Assigned song is visible on the page (shown in the Repertoire card)
    await expect(page.getByText(SONG_TITLE).filter({ visible: true }).first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test('A4.3 teacher sets a song stage from the stepper and it persists', async ({ page }) => {
    if (!lessonId || !lessonSongId) test.skip(true, 'Lesson not created in beforeAll');
    const db = adminClient();
    const stageInDb = async () =>
      (await db.from('lesson_songs').select('status').eq('id', lessonSongId!).single()).data
        ?.status;

    await page.goto(`/dashboard/lessons/${lessonId}`);
    await page.waitForLoadState('networkidle');

    if (isPhoneViewport(page)) {
      // A phone moves one stage at a time and names the current one in text.
      const next = page
        .getByRole('button', { name: `Next stage of ${SONG_TITLE}` })
        .filter({ visible: true });
      for (const stage of ['started', 'remembered']) {
        await next.click({ timeout: 15_000 });
        await expect.poll(stageInDb, { timeout: 10_000 }).toBe(stage);
      }
      await page.reload();
      await expect(
        page.getByRole('status').filter({ hasText: 'Remembered', visible: true })
      ).toBeVisible({ timeout: 15_000 });
    } else {
      const remembered = page
        .getByRole('button', { name: 'Set status to Remembered' })
        .filter({ visible: true })
        .first();
      await expect(remembered).toHaveAttribute('aria-pressed', 'false', { timeout: 15_000 });
      await remembered.click();
      await expect.poll(stageInDb, { timeout: 10_000 }).toBe('remembered');
      await page.reload();
      await expect(remembered).toHaveAttribute('aria-pressed', 'true', { timeout: 15_000 });
    }

    await db.from('lesson_songs').update({ status: 'to_learn' }).eq('id', lessonSongId);
  });

  test('A4.3 a note on the song is saved and the student reads it', async ({ page, loginAs }) => {
    const db = adminClient();
    const note = `Slower in the bridge ${Date.now()}`;
    const field = page
      .getByRole('textbox', { name: 'Per-lesson note on this song…' })
      .filter({ visible: true });

    await page.goto(`/dashboard/lessons/${lessonId}`);
    await page.waitForLoadState('networkidle');
    // Behind a toggle on the desktop, open at once on a phone.
    const toggle = page.getByRole('button', { name: 'Add note' }).filter({ visible: true });
    await expect(toggle.or(field).first()).toBeVisible({ timeout: 15_000 });
    if (await toggle.isVisible()) await toggle.click();
    await field.fill(note);
    await field.blur();
    await expect
      .poll(
        async () =>
          (await db.from('lesson_songs').select('notes').eq('id', lessonSongId!).single()).data
            ?.notes,
        { timeout: 10_000 }
      )
      .toBe(note);

    await loginAs('student');
    await page.goto(`/dashboard/lessons/${lessonId}`);
    await page.waitForLoadState('networkidle');
    const show = page.getByRole('button', { name: 'Notes & history' }).filter({ visible: true });
    const text = page.getByText(note).filter({ visible: true });
    await expect(show.or(text).first()).toBeVisible({ timeout: 15_000 });
    if (await show.isVisible()) await show.click();
    await expect(text.first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add note' })).toHaveCount(0);
  });
});
