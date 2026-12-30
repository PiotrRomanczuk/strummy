import { test, expect } from '../../fixtures';
import { adminClient } from '../../helpers/seed-ids';
import { deleteOwnStudent, insertRow, seedOwnStudent } from '../../helpers/seed-rows';

/**
 * Homework straight from the lesson page: one song with "+ Assign", or every
 * song at once. It is due at the student's next lesson and belongs to them.
 * "+ Add" opens the full form; what it saves is listed on the lesson too.
 */
const RUN = Date.now();
const SONG_A = `E2E Homework Song A ${RUN}`;
const SONG_B = `E2E Homework Song B ${RUN}`;
const NEXT_LESSON_DAY = '2031-04-08';

test.describe('Homework from a lesson', { tag: ['@teacher', '@lessons', '@assignments'] }, () => {
  test.describe.configure({ mode: 'serial' });
  // The desktop composition; the phone detail has its own actions menu.
  test.use({ viewport: { width: 1440, height: 900 } });
  let studentId = '';
  let lessonId = '';
  let songIds: string[] = [];

  const homework = async () => {
    const { data, error } = await adminClient()
      .from('assignments')
      .select('title, due_date')
      .eq('student_id', studentId)
      .order('title');
    if (error) throw error;
    return data;
  };

  test.beforeAll(async () => {
    const db = adminClient();
    const seeded = await seedOwnStudent(`Flow Homework Student ${RUN}`);
    studentId = seeded.studentId;
    const lesson = { teacher_id: seeded.teacherId, student_id: studentId, status: 'SCHEDULED' };
    lessonId = await insertRow(db, 'lessons', {
      ...lesson,
      title: `E2E Homework Lesson ${RUN}`,
      scheduled_at: new Date(Date.now() - 3_600_000).toISOString(),
    });
    await insertRow(db, 'lessons', {
      ...lesson,
      title: `E2E Homework Next Lesson ${RUN}`,
      scheduled_at: `${NEXT_LESSON_DAY}T15:00:00Z`,
    });
    for (const title of [SONG_A, SONG_B]) {
      const songId = await insertRow(db, 'songs', { title, author: 'E2E', level: 'beginner' });
      songIds.push(songId);
      await insertRow(db, 'lesson_songs', { lesson_id: lessonId, song_id: songId });
    }
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (studentId) await db.from('assignments').delete().eq('student_id', studentId);
    await deleteOwnStudent(studentId);
    if (songIds.length) await db.from('songs').delete().in('id', songIds);
    songIds = [];
  });

  test.beforeEach(async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto(`/dashboard/lessons/${lessonId}`);
  });

  test('one song becomes homework due at the next lesson', async ({ page }) => {
    // The innermost block with the song's link and its own "+ Assign".
    const entry = page
      .locator('main div')
      .filter({ has: page.locator(`a[href$="/dashboard/songs/${songIds[0]}"]`) })
      .filter({ has: page.getByRole('button', { name: 'Assign as homework' }) })
      .filter({ visible: true })
      .last();
    await entry.getByRole('button', { name: 'Assign as homework' }).click();
    await expect(page.getByText(/Assigned as homework/).filter({ visible: true })).toBeVisible({
      timeout: 15_000,
    });

    const rows = await homework();
    expect(rows).toHaveLength(1);
    expect(rows[0].title).toContain(SONG_A);
    expect(rows[0].due_date).toContain(NEXT_LESSON_DAY);
  });

  test('all songs of the lesson at once', async ({ page }) => {
    const card = page.getByTestId('lesson-assignments-card').filter({ visible: true });
    await card.getByRole('button', { name: 'Quick-assign both songs from this lesson' }).click();
    // The page re-reads itself: the new homework is listed on the lesson.
    await expect(card.getByRole('link', { name: new RegExp(SONG_B) })).toBeVisible({
      timeout: 15_000,
    });
    const titles = (await homework()).map((row) => row.title as string);
    expect(titles.some((title) => title.includes(SONG_B))).toBe(true);
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('homework written in the form stays on the lesson', async ({ page }) => {
      const title = `E2E Homework Written ${RUN}`;
      const addLink = page.locator(`a[href$="/assignments/new?lessonId=${lessonId}"]`);
      await addLink.filter({ visible: true }).click();
      await expect(page.locator(`button[data-student-id="${studentId}"]`)).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      await page.getByLabel('Task description').fill(title);
      await page.getByTestId('assignment-submit').click();
      await page.waitForURL(/\/dashboard\/assignments\/[0-9a-f-]{36}$/, { timeout: 15_000 });

      await page.goto(`/dashboard/lessons/${lessonId}`);
      const listed = page.getByRole('link', { name: new RegExp(title) });
      await expect(listed.filter({ visible: true })).toBeVisible();
    });
  });
});
