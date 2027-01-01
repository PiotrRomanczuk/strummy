import { test, expect } from '../../fixtures';
import { adminClient, getStudentId } from '../../helpers/seed-ids';
import { purgeByToken } from '../../helpers/purge';

/**
 * Song requests: a student asks for a song that is not in the library, the
 * teacher who teaches them approves one and rejects another. The approved song
 * is then in the student's repertoire.
 *
 * The app has no student-facing view of a request's status (the queue at
 * /dashboard/songs/requests is staff-only), so the "student's side" is the
 * request form and the stored status, read through the admin client.
 */

const token = Date.now();
const TITLE_A = `E2E Request A ${token}`;
const TITLE_B = `E2E Request B ${token}`;

let studentId = '';

const requestStatus = async (title: string): Promise<string | undefined> => {
  const { data } = await adminClient()
    .from('song_requests')
    .select('status')
    .eq('title', title)
    .maybeSingle();
  return data?.status;
};

test.describe.configure({ mode: 'serial' });

test.describe('Song requests', { tag: ['@cross-role', '@songs'] }, () => {
  test.beforeAll(async () => {
    studentId = await getStudentId(adminClient());
  });

  test.afterAll(async () => {
    await purgeByToken('song_requests', 'title', token);
    // The song the approval made; the repertoire entry goes with it.
    await purgeByToken('songs', 'title', token);
    // The notice each request sent to the student's teachers.
    await purgeByToken('in_app_notifications', 'body', token);
  });

  test('R1 a student files a request in the UI', async ({ page, loginAs }) => {
    await loginAs('student');
    await page.goto('/dashboard/songs');

    await page.getByRole('button', { name: 'Request a Song' }).first().click();
    // By label, not inside `dialog`: on a phone this window has no dialog role
    // (OpenProject #4205).
    await page.getByLabel(/song title/i).fill(TITLE_A);
    await page.getByLabel(/artist/i).fill('E2E Artist');
    await page.getByRole('button', { name: 'Submit Request' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Request sent' })).toBeVisible({
      timeout: 15_000,
    });

    // A second one, for the rejection below (straight into the table).
    const { error } = await adminClient()
      .from('song_requests')
      .insert({ student_id: studentId, title: TITLE_B, artist: 'E2E Artist' });
    expect(error, `request seed failed: ${error?.message}`).toBeNull();

    expect(await requestStatus(TITLE_A)).toBe('pending');
  });

  test('R2 the teacher approves one and rejects the other', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto('/dashboard/songs/requests');

    const cardA = page.locator('article', { hasText: TITLE_A });
    await expect(cardA).toBeVisible({ timeout: 20_000 });
    await cardA.getByRole('button', { name: 'Approve' }).click();
    await expect(cardA.getByText('Approved')).toBeVisible({ timeout: 15_000 });

    await expect(cardA.getByText("in the student's repertoire")).toBeVisible();
    await expect(cardA.getByRole('link', { name: 'Open song' })).toBeVisible();

    const cardB = page.locator('article', { hasText: TITLE_B });
    await cardB.getByRole('button', { name: 'Reject' }).click();
    await expect(cardB.getByText('Rejected')).toBeVisible({ timeout: 15_000 });

    expect(await requestStatus(TITLE_A)).toBe('approved');
    expect(await requestStatus(TITLE_B)).toBe('rejected');
  });

  test('R3 the student finds the approved song, not the rejected one', async ({
    page,
    loginAs,
  }) => {
    await loginAs('student');
    await page.goto('/dashboard/repertoire');
    await expect(page.getByText(TITLE_A).filter({ visible: true }).first()).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(TITLE_B)).toHaveCount(0);
  });
});
