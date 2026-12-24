import { randomUUID } from 'crypto';

import { test, expect } from '../../fixtures';
import { waitForEmail } from '../../helpers/mailpit';
import { adminClient } from '../../helpers/seed-ids';

/**
 * Manual: onboard a student who already has a lesson history, through the UI.
 *
 *  1. An admin adds the student with an e-mail address; the invite goes out with it.
 *  2. The songs of their past lessons are pasted into "Import songs": a row with a
 *     date becomes a song of that day's lesson, a row without one goes to the
 *     repertoire only.
 *
 * F02 covers the invite up to the first sign-in and student-onboarding.spec.ts the
 * import preview; this is the one that runs an import to the end.
 *
 * The person, the address and the songs are made up, and afterAll deletes them.
 * Dev stack only: adminClient() refuses production, and the invite is read from the
 * stack's Mailpit, never from a real inbox.
 *
 *   E2E_RUN_MANUAL=1 npx playwright test tests/e2e/manual/student-history-onboarding.spec.ts \
 *     --project="Desktop Chrome"
 */
const RUN = Date.now();
// Not "E2E …": the global teardown of another run deletes profiles named that way.
const NAME = `History Student ${RUN}`;
const EMAIL = `e2e.history.${RUN}@dev.local`;

// The import reuses a library song with a similar title, so each title is mostly random.
const song = (date?: string) => ({ title: `E2E Import ${randomUUID()}`, date });
const SONGS = [song('05.09.2025'), song('05.09.2025'), song('12.09.2025'), song()];
const TITLES = SONGS.map(({ title }) => title);
const SONG_LIST = SONGS.map(({ title, date }) =>
  [title, 'Import Test Band', date].filter(Boolean).join(', ')
).join('\n');

type SongRow = { songs: { title: string } };
type LessonRow = { scheduled_at: string; lesson_songs: SongRow[] };
const titlesOf = (rows: SongRow[]) => rows.map((row) => row.songs.title).sort();

test.describe('Student with a lesson history — manual onboarding', () => {
  test.skip(
    !process.env.E2E_RUN_MANUAL,
    'manual onboarding flow on the dev stack — opt in with E2E_RUN_MANUAL=1'
  );
  test.setTimeout(180_000);

  // Opened first, so a run aimed at production is refused before it creates anything.
  test.beforeAll(() => void adminClient());

  test.afterAll(async () => {
    const db = adminClient();
    const found = await db
      .from('profiles')
      .select('id, user_id')
      .or(`email.eq.${EMAIL},invite_email.eq.${EMAIL}`);
    // Deletes cascade: the account takes the profile along, and the profile its lessons
    // and repertoire. Everything is tried before anything is reported.
    const students = await Promise.all(
      (found.data ?? []).map(({ id, user_id }) =>
        user_id ? db.auth.admin.deleteUser(user_id) : db.from('profiles').delete().eq('id', id)
      )
    );
    const songs = await db.from('songs').delete().in('title', TITLES);
    expect([found, ...students, songs].map(({ error }) => error).filter(Boolean)).toEqual([]);
  });

  test('add the student, then import the lessons they already had', async ({ page, loginAs }) => {
    const db = adminClient();
    const startedAt = Date.now();
    await loginAs('admin');

    await page.goto('/dashboard/users/new');
    await page.waitForLoadState('networkidle');
    const form = page.locator('form#create-student-form');
    await form.getByPlaceholder('e.g. Emma Johnson').fill(NAME);
    await form.locator('input[type="email"]').first().fill(EMAIL);
    await page.getByRole('button', { name: 'Add student' }).first().click();
    await page.waitForURL(/\/dashboard\/users\/[0-9a-f-]{36}$/, { timeout: 45_000 });
    const studentId = new URL(page.url()).pathname.split('/').pop()!;

    const invite = await waitForEmail(EMAIL, 20_000, startedAt - 2_000);
    expect(invite.Subject).toMatch(/invite|zaproszenie/i);

    await page.goto(`/dashboard/users/${studentId}/import`);
    await page.waitForLoadState('networkidle');
    await page.locator('textarea').fill(SONG_LIST);
    await page.getByRole('button', { name: `Import ${SONGS.length} songs` }).click();
    await expect(page.getByText(/Import (complete|finished)/)).toBeVisible({ timeout: 60_000 });

    const { data: lessons } = await db
      .from('lessons')
      .select('scheduled_at, lesson_songs(songs(title))')
      .eq('student_id', studentId)
      .order('scheduled_at')
      .overrideTypes<LessonRow[], { merge: false }>();
    expect(
      lessons?.map((lesson) => [lesson.scheduled_at.slice(0, 10), titlesOf(lesson.lesson_songs)])
    ).toEqual([
      ['2025-09-05', TITLES.slice(0, 2).sort()],
      ['2025-09-12', TITLES.slice(2, 3)],
    ]);

    const { data: repertoire } = await db
      .from('student_repertoire')
      .select('songs(title)')
      .eq('student_id', studentId)
      .overrideTypes<SongRow[], { merge: false }>();
    expect(titlesOf(repertoire ?? [])).toEqual([...TITLES].sort());
  });
});
