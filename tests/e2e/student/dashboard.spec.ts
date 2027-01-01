import { test, expect } from '../../fixtures';
import { createOwnAccount, signInOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { purgeAccountsByToken, purgeByToken } from '../../helpers/purge';
import { adminClient, getTeacherId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * The student's dashboard answers "what do I practise today?": the next lesson,
 * the open homework, the teacher's words from the last lesson and the student's
 * own songs. An account of its own: the shared student carries the lessons and
 * homework of every spec running beside this one.
 */
const RUN = Date.now();
const SONG = `E2E Home Song ${RUN}`;
const HOMEWORK = `E2E Home Homework ${RUN}`;
const RECAP = `Keep the wrist loose ${RUN}`;
const DAY = 86_400_000;

test.describe('Student dashboard', { tag: ['@student', '@dashboard'] }, () => {
  test.setTimeout(120_000);
  let account: OwnAccount;
  let nextLessonId = '';
  let homeworkId = '';

  test.beforeAll(async () => {
    const db = adminClient();
    account = await createOwnAccount(RUN, 'home-student', { is_student: true });
    const teacherId = await getTeacherId(db);
    const pair = { teacher_id: teacherId, student_id: account.profileId };
    const link = await db.from('teacher_student_links').insert({ ...pair, source: 'created' });
    if (link.error) throw link.error;

    const songId = await insertRow(db, 'songs', { title: SONG, author: 'E2E', level: 'beginner' });
    await insertRow(db, 'student_repertoire', {
      student_id: account.profileId,
      song_id: songId,
      current_status: 'started',
    });
    await insertRow(db, 'lessons', {
      ...pair,
      title: `E2E Home Past ${RUN}`,
      scheduled_at: new Date(RUN - 3 * DAY).toISOString(),
      status: 'COMPLETED',
      notes: RECAP,
    });
    nextLessonId = await insertRow(db, 'lessons', {
      ...pair,
      title: `E2E Home Next ${RUN}`,
      scheduled_at: new Date(RUN + 3.5 * DAY).toISOString(),
      status: 'SCHEDULED',
    });
    homeworkId = await insertRow(db, 'assignments', {
      ...pair,
      title: HOMEWORK,
      status: 'not_started',
      due_date: new Date(RUN + 3 * DAY).toISOString(),
    });
  });

  test.afterAll(async () => {
    await purgeAccountsByToken(RUN);
    await purgeByToken('songs', 'title', RUN);
  });

  test('shows the next lesson, the homework, the last recap and the songs', async ({ page }) => {
    await signInOwnAccount(page, account);
    const main = page.locator('main');

    await expect(main.locator(`a[href="/dashboard/lessons/${nextLessonId}"]`).first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(main.getByText(/in 3 days/i).first()).toBeVisible();
    await expect(main.getByText(RECAP)).toBeVisible();
    await expect(main.getByText(SONG).filter({ visible: true }).first()).toBeVisible();

    await main.getByRole('link', { name: `Open ${HOMEWORK}` }).click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/assignments/${homeworkId}`), {
      timeout: 25_000,
    });
  });
});
