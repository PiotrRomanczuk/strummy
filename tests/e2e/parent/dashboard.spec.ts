import { test, expect } from '../../fixtures';
import { createOwnAccount, signInOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { purgeAccountsByToken, purgeByToken } from '../../helpers/purge';
import { adminClient, getTeacherId } from '../../helpers/seed-ids';
import { deleteOwnStudent, insertRow } from '../../helpers/seed-rows';

/**
 * The parent's one page: profiles.is_parent + profiles.parent_id (student ->
 * parent) drive the ParentView. The family is the spec's own, so that what the
 * page must show does not depend on what the shared accounts happen to hold.
 */
const RUN = Date.now();
const CHILD = `Flow Parent Child ${RUN}`;
const HOMEWORK = `Flow Parent Homework ${RUN}`;
const LESSON = `Flow Parent Lesson ${RUN}`;
const SONG = `Flow Parent Song ${RUN}`;

test.describe('Parent dashboard', { tag: ['@parent', '@dashboard'] }, () => {
  test.describe.configure({ mode: 'serial', timeout: 60_000 });
  let parent: OwnAccount;
  let childId = '';

  test.beforeAll(async () => {
    const db = adminClient();
    const teacherId = await getTeacherId(db);
    parent = await createOwnAccount(RUN, 'parenthome', { is_parent: true });
    childId = await insertRow(db, 'profiles', {
      full_name: CHILD,
      is_student: true,
      is_shadow: true,
      parent_id: parent.profileId,
    });
    await insertRow(db, 'assignments', {
      teacher_id: teacherId,
      student_id: childId,
      title: HOMEWORK,
      status: 'not_started',
    });
    await insertRow(db, 'lessons', {
      teacher_id: teacherId,
      student_id: childId,
      title: LESSON,
      scheduled_at: new Date(RUN - 3 * 86_400_000).toISOString(),
      status: 'COMPLETED',
    });
    const songId = await insertRow(db, 'songs', { title: SONG, author: 'E2E', level: 'beginner' });
    await insertRow(db, 'student_repertoire', { student_id: childId, song_id: songId });
  });

  test.afterAll(async () => {
    await purgeByToken('assignments', 'title', RUN);
    await deleteOwnStudent(childId);
    await purgeByToken('songs', 'title', RUN);
    await purgeAccountsByToken(RUN);
  });

  test.beforeEach(async ({ page }) => {
    await signInOwnAccount(page, parent);
  });

  test('parent lands on the family portal and sees their linked child', async ({ page }) => {
    await expect(page.getByText('Checking in on')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { level: 1, name: CHILD })).toBeVisible();
    // The stat chip's label (the songs card title is capitalised).
    await expect(page.getByText(/^songs?$/)).toBeVisible();
  });

  test("parent sees the child's homework, past lesson and song", async ({ page }) => {
    await expect(page.getByTestId('parent-assignments')).toContainText(HOMEWORK, {
      timeout: 15_000,
    });
    await expect(page.getByTestId('parent-past-lessons')).toContainText(LESSON);
    await expect(page.getByTestId('parent-songs')).toContainText(SONG);
  });

  test('parent has no teacher/admin nav items', async ({ page }) => {
    await expect(page.getByRole('heading', { level: 1, name: CHILD })).toBeVisible({
      timeout: 15_000,
    });
    // By href, not label: labels get renamed ("People" → "Students") and a
    // stale label makes toHaveCount(0) pass forever.
    for (const route of ['users', 'songs', 'lessons', 'assignments', 'logs']) {
      await expect(page.locator(`a[href^="/dashboard/${route}"]`)).toHaveCount(0);
    }
  });

  test('parent is redirected from the list of students to their own page', async ({ page }) => {
    await page.goto('/dashboard/users');
    await expect(page).toHaveURL(/\/dashboard\/?(\?.*)?$/);
    await expect(page.getByRole('heading', { level: 1, name: CHILD })).toBeVisible({
      timeout: 15_000,
    });
  });
});
