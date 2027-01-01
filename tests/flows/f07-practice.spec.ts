import { test, expect } from '../fixtures';
import { createOwnAccount, signInOwnAccount, type OwnAccount } from '../helpers/own-account';
import { purgeAccountsByToken } from '../helpers/purge';
import { adminClient } from '../helpers/seed-ids';

/**
 * F07 — Practice: student logs → dashboard → teacher sees at-risk.
 *
 * Order matters and is deliberate (serial): F07.3 looks for the practice-gap
 * flag first, because any logged practice clears it, with or without a song.
 * So F07.2 seeds the session it reads itself, after F07.3 has looked; without a
 * song_id, so that it does not depend on F07.1.
 *
 * A teacher and a student of its own: any practice clears the flag, and the
 * shared student logs some in parallel specs; the list also shows only the worst
 * five students of a teacher.
 */
const RUN = Date.now();
const SONG = `E2E Flow Practice Song ${RUN}`;
const STALE_DAYS = 20; // >= PRACTICE_AT_RISK_DAYS (14): the "at risk" tier
const SEEDED_MINUTES = 17; // unusual on purpose, so the Activity row is ours

test.describe('F07 practice', { tag: ['@flow'] }, () => {
  // Serial for the ordering above; 90 s because a re-login plus a cold
  // dashboard compile on the shared dev server can pass the default 30 s.
  test.describe.configure({ mode: 'serial', timeout: 90_000 });
  let teacher: OwnAccount;
  let student: OwnAccount;
  let songId = '';
  let repertoireId = '';
  let lessonId = '';

  test.beforeAll(async () => {
    const db = adminClient();
    teacher = await createOwnAccount(RUN, 'practiceteacher', { is_teacher: true });
    student = await createOwnAccount(RUN, 'practicestudent', { is_student: true });
    const { data: song, error: songError } = await db
      .from('songs')
      .insert({ title: SONG, author: 'E2E Flow', level: 'beginner' })
      .select('id')
      .single();
    if (songError || !song) throw new Error(`seed song: ${songError?.message}`);
    songId = song.id;
    const stale = new Date(Date.now() - STALE_DAYS * 86_400_000).toISOString();
    const { data: rep, error: repError } = await db
      .from('student_repertoire')
      .insert({ student_id: student.profileId, song_id: songId, last_practiced_at: stale })
      .select('id')
      .single();
    if (repError || !rep) throw new Error(`seed repertoire: ${repError?.message}`);
    repertoireId = rep.id;
    // The at-risk query only considers students with a lesson with this teacher.
    const { data: lesson, error: lessonError } = await db
      .from('lessons')
      .insert({
        teacher_id: teacher.profileId,
        student_id: student.profileId,
        title: `E2E Flow Practice Lesson ${RUN}`,
        scheduled_at: '2030-06-01T10:00:00Z',
        status: 'SCHEDULED',
      })
      .select('id')
      .single();
    if (lessonError || !lesson) throw new Error(`seed lesson: ${lessonError?.message}`);
    lessonId = lesson.id;

    // Only students who can log practice are flagged: sign this one in once.
    // A client of its own, because it carries the student's session afterwards.
    const { error } = await adminClient().auth.signInWithPassword({
      email: student.email,
      password: student.passphrase,
    });
    if (error) throw new Error(`claim the student account: ${error.message}`);
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (lessonId) await db.from('lessons').delete().eq('id', lessonId);
    // Practice and repertoire go with the account.
    await purgeAccountsByToken(RUN);
    if (songId) await db.from('songs').delete().eq('id', songId);
  });

  const attentionRow = (page: import('@playwright/test').Page) =>
    page
      .getByTestId('attention-row')
      .filter({ has: page.locator(`a[href="/dashboard/users/${student.profileId}"]`) });

  test('F07.3 the teacher sees the student flagged before the session', async ({ page }) => {
    await signInOwnAccount(page, teacher);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(page.getByText('Needs attention', { exact: true }).first()).toBeVisible({
      timeout: 15_000,
    });
    const row = attentionRow(page);
    await expect(row).toBeVisible({ timeout: 15_000 });
    const reason = row.getByText(/No practice logged in \d+ days/);
    await expect(reason).toBeVisible();
    const days = parseInt(((await reason.textContent()) ?? '').match(/\d+/)?.[0] ?? '0', 10);
    expect(days).toBeGreaterThanOrEqual(STALE_DAYS);
    expect(days).toBeLessThanOrEqual(STALE_DAYS + 1);
  });

  test('F07.1 the student logs a practice session', async ({ page }) => {
    await signInOwnAccount(page, student);
    await page.goto('/dashboard/practice');
    await expect(page.getByRole('button', { name: 'Log practice' })).toBeVisible({
      timeout: 30_000,
    });
    await page
      .getByRole('group', { name: /Duration|Czas trwania/ })
      .getByRole('button', { name: '10', exact: true })
      .click();
    await page.locator('#practice-song').click();
    await page.getByRole('option', { name: new RegExp(SONG) }).click();
    await page.locator('textarea#practice-notes').fill(`Flow F07 logged ${RUN}`);
    await page.getByRole('button', { name: 'Log practice' }).click();

    const db = adminClient();
    await expect
      .poll(
        async () =>
          (
            await db
              .from('practice_sessions')
              .select('id', { count: 'exact', head: true })
              .eq('song_id', songId)
          ).count,
        { timeout: 30_000 }
      )
      .toBe(1);
    await expect(page.getByText(/Practice logged/i).first()).toBeVisible({ timeout: 15_000 });
    // The repertoire trigger moved last_practiced_at to now: the gap is closed.
    const { data: rep } = await db
      .from('student_repertoire')
      .select('last_practiced_at')
      .eq('id', repertoireId)
      .single();
    const ageMs = Date.now() - new Date(rep?.last_practiced_at ?? 0).getTime();
    expect(ageMs).toBeLessThan(5 * 60_000);
  });

  test("F07.2 the student dashboard shows this week's practice", async ({ page }) => {
    const { error } = await adminClient()
      .from('practice_sessions')
      .insert({
        student_id: student.profileId,
        duration_minutes: SEEDED_MINUTES,
        notes: `Flow F07 seeded ${RUN}`,
      });
    expect(error).toBeNull();

    await signInOwnAccount(page, student);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    await expect(
      page
        .locator('main')
        .getByText(`${SEEDED_MINUTES} min practice`)
        .filter({ visible: true })
        .first()
    ).toBeVisible({ timeout: 15_000 });
  });

  test('F07.3 the flag is gone once the student has practised', async ({ page }) => {
    // Self-contained: freshen the row here rather than relying on F07.1.
    const { error } = await adminClient()
      .from('student_repertoire')
      .update({ last_practiced_at: new Date().toISOString() })
      .eq('id', repertoireId);
    expect(error).toBeNull();
    await signInOwnAccount(page, teacher);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
    // The roster first: on a loading page no row is there either. The card itself
    // is gone together with the last flag.
    await expect(page.getByText('1 active students').filter({ visible: true }).first()).toBeVisible(
      { timeout: 15_000 }
    );
    await expect(attentionRow(page)).toHaveCount(0);
  });
});
