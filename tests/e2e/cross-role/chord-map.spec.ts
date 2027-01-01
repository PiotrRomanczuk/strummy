import { test, expect } from '../../fixtures';
import { createOwnAccount, signInOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { purgeAccountsByToken, purgeByToken } from '../../helpers/purge';
import { adminClient, getTeacherId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * The chord map: shapes a student knows from their lessons, and which songs a
 * new shape would open. A student sees it once the teacher turns it on; the
 * teacher sees it either way.
 */
const RUN = Date.now();
// Titles start with "0": the list of playable songs is by title and shows eight.
const PLAYED = `0 E2E Map Played ${RUN}`;
const ONE_SHAPE_AWAY = `0 E2E Map One Away ${RUN}`;

test.describe('Chord map', { tag: ['@student', '@teacher', '@permissions'] }, () => {
  test.describe.configure({ mode: 'serial' });
  let student: OwnAccount;

  test.beforeAll(async () => {
    const db = adminClient();
    student = await createOwnAccount(RUN, 'chordmap', { is_student: true });
    const song = { author: 'E2E', level: 'beginner' };
    const playedId = await insertRow(db, 'songs', { ...song, title: PLAYED, chords: 'C, G' });
    // A tile needs two songs with the shape; the second one stays out of reach.
    await insertRow(db, 'songs', { ...song, title: ONE_SHAPE_AWAY, chords: 'C, G, G#dim' });
    await insertRow(db, 'songs', {
      ...song,
      title: `0 E2E Map Two Away ${RUN}`,
      chords: 'G#dim, C#dim',
    });
    const lessonId = await insertRow(db, 'lessons', {
      teacher_id: await getTeacherId(db),
      student_id: student.profileId,
      title: `E2E Map Lesson ${RUN}`,
      status: 'COMPLETED',
      scheduled_at: new Date(Date.now() - 86_400_000).toISOString(),
    });
    await insertRow(db, 'lesson_songs', { lesson_id: lessonId, song_id: playedId });
  });

  test.afterAll(async () => {
    await purgeByToken('lessons', 'title', RUN);
    await purgeAccountsByToken(RUN);
    await purgeByToken('songs', 'title', RUN);
  });

  test('is closed to a student until it is turned on', async ({ page }) => {
    await signInOwnAccount(page, student);
    await page.goto('/dashboard/chord-map');
    await expect(page).toHaveURL(/\/dashboard\/repertoire/, { timeout: 15_000 });
  });

  test('shows the student what one more shape would open', async ({ page }) => {
    const { error } = await adminClient()
      .from('student_feature_access')
      .insert({ student_id: student.profileId, feature_key: 'chord-map' });
    expect(error).toBeNull();
    await signInOwnAccount(page, student);
    await page.goto('/dashboard/chord-map');
    await page.waitForLoadState('networkidle');

    const tile = (shape: string) =>
      page.getByRole('button', { name: new RegExp(`^${shape} ?in `) });
    await expect(tile('C')).toHaveAttribute('aria-pressed', 'true');
    await expect(tile('G')).toHaveAttribute('aria-pressed', 'true');
    await expect(tile('G#dim')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByRole('link', { name: new RegExp(PLAYED) })).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(ONE_SHAPE_AWAY) })).toHaveCount(0);

    await tile('G#dim').click();
    await expect(page.getByRole('link', { name: new RegExp(ONE_SHAPE_AWAY) })).toBeVisible();
    await page.getByRole('button', { name: 'Start over' }).click();
    await expect(page.getByRole('link', { name: new RegExp(ONE_SHAPE_AWAY) })).toHaveCount(0);
  });

  test("opens for the student's teacher and for no other student", async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto(`/dashboard/users/${student.profileId}/chord-map`);
    await expect(
      page.getByRole('heading', { name: `Chord map: Flow chordmap ${RUN}` })
    ).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('link', { name: new RegExp(PLAYED) })).toBeVisible();

    await loginAs('student');
    await page.goto(`/dashboard/users/${student.profileId}/chord-map`);
    await expect(page).not.toHaveURL(new RegExp(student.profileId), { timeout: 15_000 });
    await expect(page.getByText(`Flow chordmap ${RUN}`)).toHaveCount(0);
  });
});
