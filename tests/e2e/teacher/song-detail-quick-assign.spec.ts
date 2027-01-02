import { test, expect } from '../../fixtures';
import { adminClient, getStudentId } from '../../helpers/seed-ids';
import { pickSongLevel } from '../../helpers/song-form';

/**
 * Song detail — Quick Assign sidebar widget. A teacher assigns a song to a
 * student with a due date + goal; the student then sees it in their
 * repertoire. Staff-only: hidden from the student's own view.
 */

const timestamp = Date.now();
const SONG_TITLE = `E2E Quick Assign Song ${timestamp}`;
const DUE_DATE = new Date(timestamp + 30 * 86_400_000).toISOString().slice(0, 10);
const GOAL = 'Memorise intro';

test.describe('Song detail — Quick assign', { tag: ['@teacher', '@songs'] }, () => {
  let songId: string | null = null;

  // These drive the desktop song form ("Create song" header button, cover URL
  // field); phones get the step wizard, covered in songs-crud.
  test.use({ viewport: { width: 1440, height: 900 } });

  // Service-role delete: both tests end signed in as the student, whose
  // DELETE /api/song was refused, so every run leaked its song.
  test.afterEach(async () => {
    if (songId) {
      const db = adminClient();
      await db.from('student_repertoire').delete().eq('song_id', songId);
      const { error } = await db.from('songs').delete().eq('id', songId);
      expect(error, `song cleanup failed: ${error?.message}`).toBeNull();
    }
    songId = null;
  });

  test('teacher assigns a song to a student with a due date and goal, student sees it', async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(90_000);

    await loginAs('teacher');
    await page.goto('/dashboard/songs/new');
    await page.waitForLoadState('networkidle');
    await page.locator('input[name="title"]').fill(SONG_TITLE);
    await page.locator('input[name="author"]').fill('E2E Quick Assign Artist');
    await pickSongLevel(page);
    await page.getByRole('button', { name: 'Create song' }).click();
    await page.waitForURL(/\/dashboard\/songs\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    songId = new URL(page.url()).pathname.split('/').pop() ?? null;

    await page.locator('#quick-assign').scrollIntoViewIfNeeded();
    await expect(page.locator('#quick-assign')).toBeInViewport();

    const studentDb = adminClient();
    const studentId = await getStudentId(studentDb);
    // Claude Design quick-assign: students are added from a select, as chips.
    await page.getByTestId('quick-assign-add-student').click();
    const { data: student } = await studentDb
      .from('profiles')
      .select('full_name, email')
      .eq('id', studentId)
      .single();
    await page.getByRole('option', { name: student?.full_name ?? student?.email ?? '' }).click();
    await page.getByTestId('quick-assign-due-date').fill(DUE_DATE);
    await page.getByTestId('quick-assign-goal').fill(GOAL);
    await page.getByTestId('quick-assign-submit').click();

    await expect(page.getByText(/assigned to 1 student/i)).toBeVisible({ timeout: 10_000 });
    const { data: entry, error } = await studentDb
      .from('student_repertoire')
      .select('due_date, goal_text')
      .eq('song_id', songId!)
      .eq('student_id', studentId)
      .single();
    expect(error).toBeNull();
    expect(entry).toEqual({ due_date: DUE_DATE, goal_text: GOAL });

    await loginAs('student');
    await page.goto('/dashboard/repertoire');
    await page.waitForLoadState('networkidle');
    await expect(page.getByText(SONG_TITLE).first()).toBeVisible({ timeout: 10_000 });
  });

  test('student does not see the Quick assign widget on a song page', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto('/dashboard/songs/new');
    await page.waitForLoadState('networkidle');
    await page.locator('input[name="title"]').fill(SONG_TITLE);
    await page.locator('input[name="author"]').fill('E2E Quick Assign Artist');
    await pickSongLevel(page);
    await page.getByRole('button', { name: 'Create song' }).click();
    await page.waitForURL(/\/dashboard\/songs\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    songId = new URL(page.url()).pathname.split('/').pop() ?? null;

    await loginAs('student');
    await page.goto(`/dashboard/songs/${songId}`);

    // The song itself first: a "not found" page has no widget either.
    await expect(page.getByRole('heading', { name: SONG_TITLE }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator('#quick-assign')).toHaveCount(0);
  });
});
