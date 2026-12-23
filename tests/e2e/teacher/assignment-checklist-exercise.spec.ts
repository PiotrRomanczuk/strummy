import { test, expect } from '../../fixtures';
import { openAssignmentExtras, sendAssignmentButton } from '../../helpers/assignment-form';
import { purgeByToken } from '../../helpers/purge';
import { adminClient, getStudentId } from '../../helpers/seed-ids';

/**
 * A teacher links an exercise to a checklist step of a new assignment; the
 * student opens the assignment and unfolds the exercise's tab under that step.
 * The exercise is seeded here (a `songs` row in the exercises category) and
 * carries the run's token, like the assignment.
 */
const ts = Date.now();
const EXERCISE = `E2E Exercise ${ts}`;
const TITLE = `E2E Assignment ${ts}`;
const TAB = 'e|--1-2-3-4--|';

test.describe('Checklist step with an exercise', { tag: ['@teacher', '@assignments'] }, () => {
  let studentName = '';

  test.beforeAll(async () => {
    const db = adminClient();
    const { data, error: studentError } = await db
      .from('profiles')
      .select('full_name')
      .eq('id', await getStudentId(db))
      .single();
    if (studentError || !data?.full_name) throw new Error('seeded student has no name');
    studentName = data.full_name;
    const { error } = await db.from('songs').insert({
      title: EXERCISE,
      author: 'E2E',
      category: 'Ćwiczenia',
      level: 'beginner',
      tab_notation: TAB,
    });
    if (error) throw new Error(`seed exercise: ${error.message}`);
  });

  test.afterAll(async () => {
    await purgeByToken('assignments', 'title', ts);
    await purgeByToken('songs', 'title', ts);
  });

  test('teacher links an exercise to a step → student unfolds its tab', async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(120_000);
    await loginAs('teacher');
    await page.goto('/dashboard/assignments/new');
    // The pill shows the first name only.
    const firstName = studentName.split(' ')[0];
    await page.getByTestId('student-pill').filter({ hasText: firstName }).first().click();
    await page.getByPlaceholder(/What should the student do/).fill('Warm up before the songs.');
    await openAssignmentExtras(page);
    await page.locator('#assignment-title').fill(TITLE);

    await page.getByRole('button', { name: '+ Add checklist item' }).click();
    await page.getByRole('button', { name: 'Add exercise to item 1' }).click();
    await page.getByPlaceholder(/Search \d+ exercises/).fill(EXERCISE);
    await page.getByRole('option', { name: new RegExp(EXERCISE) }).click();
    // An empty step takes the exercise's title.
    await expect(page.getByLabel('Checklist item 1')).toHaveValue(EXERCISE);

    await sendAssignmentButton(page).click();
    await page.waitForURL(/\/dashboard\/assignments\/[0-9a-f-]{36}$/, { timeout: 20_000 });
    const assignmentPath = new URL(page.url()).pathname;

    await loginAs('student');
    await page.goto(assignmentPath);
    await page.getByRole('button', { name: `Exercise: ${EXERCISE}` }).click();
    await expect(page.locator('pre').filter({ hasText: '1-2-3-4' })).toBeVisible();
    await expect(page.getByRole('checkbox').first()).not.toBeChecked();
  });
});
