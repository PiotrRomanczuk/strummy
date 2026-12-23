import type { Page } from '@playwright/test';

import { test, expect } from '../../fixtures';
import { purgeByToken } from '../../helpers/purge';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';

/**
 * Who may open what on a student's profile — @security.
 *
 * No mocks: the running app, the dev stack, the seeded role accounts. The
 * seeded teacher teaches the seeded student (the users-management spec relies
 * on it), so "own student" needs no seeding. Other teachers' students:
 * teacher-isolation.spec.ts. The admin side (roles, deactivation, sign-in):
 * F11.2 / F11.4 in tests/flows. The one allowed path checked here: an admin on a
 * person's sign-in account page.
 *
 * Only the shadow profile in the last test is created here; it is deleted by
 * its id and by the run's token, also when the test fails.
 */
const TOKEN = Date.now();
const SHADOW_NAME = `Perm Shadow ${TOKEN}`;

const DASHBOARD = /\/dashboard(\?.*)?$/;

async function expectSentToDashboard(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(DASHBOARD, { timeout: 30_000 });
}

test.describe('Users: who opens what', { tag: ['@security', '@cross-role', '@users'] }, () => {
  test.describe.configure({ mode: 'serial' });
  let studentId = '';
  let shadowId = '';

  test.beforeAll(async () => {
    studentId = await getStudentId(adminClient());
  });

  test.afterAll(async () => {
    const db = adminClient();
    // The links cascade with the profile.
    if (shadowId) await db.from('profiles').delete().eq('id', shadowId);
    await purgeByToken('profiles', 'full_name', TOKEN);
  });

  test('a teacher has no account page, no roles and no active switch on their own student', async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(90_000);
    await loginAs('teacher');

    // The sign-in account page is admin-only: a teacher is sent to the dashboard.
    await expectSentToDashboard(page, `/dashboard/users/${studentId}/account`);

    // The edit form of a student they teach opens, but without the roles and the switch.
    await page.goto(`/dashboard/users/${studentId}/edit`);
    await expect(page.getByTestId('user-edit-card-access')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('checkbox')).toHaveCount(0);
    await expect(page.getByText('Active (login enabled)')).toHaveCount(0);

    // The card's "More" menu offers Edit but not Account.
    await page.goto(`/dashboard/users/${studentId}`);
    const menu = page.getByRole('menuitem', { name: 'Edit', exact: true });
    await expect(async () => {
      await page.getByTestId('header-more').click();
      await expect(menu).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expect(page.getByRole('menuitem', { name: 'Account', exact: true })).toHaveCount(0);
  });

  test('a student opening their own card, account page or edit form lands on the dashboard', async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(90_000);
    await loginAs('student');

    for (const path of [
      `/dashboard/users/${studentId}`,
      `/dashboard/users/${studentId}/account`,
      `/dashboard/users/${studentId}/edit`,
    ]) {
      await expectSentToDashboard(page, path);
      await expect(page.getByTestId('user-edit-card-access')).toHaveCount(0);
    }
  });

  test("an admin opens a person's sign-in account page and sees the account", async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(90_000);
    const { data: person, error } = await adminClient()
      .from('profiles')
      .select('email, user_id')
      .eq('id', studentId)
      .single();
    if (error || !person?.email || !person.user_id) {
      throw new Error(`read the seeded student failed: ${error?.message}`);
    }

    await loginAs('admin');
    await page.goto(`/dashboard/users/${studentId}/account`);
    // The allowed path: the page stays, and shows what the auth server returned.
    await expect(page.getByTestId('auth-account')).toBeVisible({ timeout: 30_000 });
    await expect(page).toHaveURL(new RegExp(`/dashboard/users/${studentId}/account$`));
    await expect(page.getByText(person.user_id).filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText(person.email).filter({ visible: true }).first()).toBeVisible();
  });

  test('a teacher deletes their own student that has no account', async ({ page, loginAs }) => {
    test.setTimeout(90_000);
    const db = adminClient();
    const { data, error } = await db
      .from('profiles')
      .insert({
        full_name: SHADOW_NAME,
        is_student: true,
        is_shadow: true,
        student_status: 'active',
      })
      .select('id')
      .single();
    if (error || !data) throw new Error(`seed shadow failed: ${error?.message}`);
    shadowId = data.id as string;
    const { error: linkError } = await db.from('teacher_student_links').insert({
      teacher_id: await getTeacherId(db),
      student_id: shadowId,
      source: 'created',
    });
    if (linkError) throw new Error(`seed link failed: ${linkError.message}`);

    await loginAs('teacher');
    await page.goto(`/dashboard/users/${shadowId}`);
    const remove = page.getByRole('menuitem', { name: 'Delete profile' });
    await expect(async () => {
      await page.getByTestId('header-more').click();
      await expect(remove).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await remove.click();
    await page.getByTestId('delete-shadow-confirm').click();
    await page.waitForURL(/\/dashboard\/users$/, { timeout: 30_000 });

    await expect
      .poll(async () => (await db.from('profiles').select('id').eq('id', shadowId)).data?.length, {
        timeout: 15_000,
      })
      .toBe(0);
    await expect(page.getByText(SHADOW_NAME)).toHaveCount(0);
  });
});
