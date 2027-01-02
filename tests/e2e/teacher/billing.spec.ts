import type { Page } from '@playwright/test';

import { test, expect } from '../../fixtures';
import { createPerson, signInAsPerson, type Person } from '../../helpers/people';
import { purgeAccountsByToken } from '../../helpers/purge';
import { adminClient, getStudentId, getTeacherId } from '../../helpers/seed-ids';
import { insertRow } from '../../helpers/seed-rows';

/**
 * What the money loop in F13 (sale → payment → lessons held → the student's
 * view) leaves out: changing and switching off a package, withdrawing an unpaid
 * one, the parent's view, and who finds no billing at all.
 *
 * Only an admin runs billing, so the owner here is an admin who teaches, with a
 * student and a parent of their own. The shared teacher account, which is not an
 * admin, is used for the opposite: it must find no trace of billing.
 *
 * One file, serial: one seeded family.
 */
const RUN = Date.now();
const NAME = `E2E Karnet ${RUN}`;

const UNPAID = `E2E Unpaid ${RUN}`;
/** Lessons the student has paid for. */
const BALANCE = 3;

const balanceOf = async (page: Page) =>
  Number(await page.getByTestId('student-billing-balance').getAttribute('data-balance'));

test.describe('Billing', { tag: ['@teacher'] }, () => {
  test.describe.configure({ mode: 'serial' });
  let owner: Person;
  let student: Person;
  let parent: Person;

  const openBillingTab = async (page: Page) => {
    await page.goto(`/dashboard/users/${student.id}`);
    await page.getByRole('tab', { name: /Rozliczenia|Billing/ }).click();
    await expect(page.getByTestId('student-billing')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('sell-package')).toBeEnabled({ timeout: 15_000 });
  };

  const sellPackage = async (page: Page) => {
    const option = page.locator('#sell-package option', { hasText: NAME });
    await page
      .locator('#sell-package')
      .selectOption((await option.getAttribute('value')) as string);
    await page.getByTestId('sell-package').click();
  };

  test.beforeAll(async () => {
    const db = adminClient();
    owner = await createPerson('bill.owner', RUN, { is_teacher: true, is_admin: true });
    parent = await createPerson('bill.parent', RUN, { is_parent: true });
    student = await createPerson('bill.student', RUN, { is_student: true, parent_id: parent.id });
    // What the withdrawal and the parent's view start from; selling and crediting through the page is F13.
    await insertRow(db, 'lesson_packages', {
      teacher_id: owner.id,
      name: NAME,
      lesson_count: 4,
      price_cents: 48000,
    });
    await insertRow(db, 'lesson_credit_entries', {
      teacher_id: owner.id,
      student_id: student.id,
      delta: BALANCE,
      reason: 'manual',
    });
  });

  test.afterAll(async () => {
    const db = adminClient();
    const people = [owner?.id].filter(Boolean);
    for (const table of ['package_purchases', 'lesson_credit_entries', 'lessons']) {
      const { error } = await db.from(table).delete().in('teacher_id', people);
      if (error) throw new Error(`purge ${table}: ${error.message}`);
    }
    // Packages, settings, links and notices go with the accounts.
    await purgeAccountsByToken(RUN);
  });

  test('teacher adds a package, edits its price and switches it off', async ({
    page,
  }, testInfo) => {
    await signInAsPerson(page, owner);
    await page.goto('/dashboard/settings?tab=billing');

    // The add form opens from "+ New package" (or the empty state's button).
    await page
      .getByRole('button', { name: /nowy karnet|new package/i })
      .first()
      .click({ timeout: 15_000 });
    const addForm = page.getByTestId('package-add-form');
    const addButton = addForm.getByRole('button', { name: /dodaj karnet|add package/i });
    await expect(addButton).toBeEnabled({ timeout: 15_000 });
    await addForm.getByLabel(/nazwa|name/i).fill(`${NAME} edit`);
    await addForm.getByLabel(/liczba lekcji|lessons/i).fill('4');
    await addForm.getByLabel(/cena|price/i).fill('480');
    await addButton.click();

    const row = page.getByTestId('billing-package-row').filter({ hasText: `${NAME} edit` });
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row).toContainText('480');
    await page.screenshot({ path: testInfo.outputPath('01-package-added.png'), fullPage: true });

    await row.getByRole('button', { name: /edytuj|edit/i }).click();
    // While editing, the name sits in an input, so the row no longer matches by text.
    const editForm = page.getByTestId('package-edit-form');
    await editForm.getByLabel(/cena|price/i).fill('500,50');
    await editForm.getByRole('button', { name: /zapisz|save/i }).click();
    await expect(row).toContainText(/500[.,]50/, { timeout: 15_000 });

    await row.getByRole('button', { name: /wyłącz|switch off/i }).click();
    await expect(row.getByText(/wyłączony|^off$/i)).toBeVisible({ timeout: 15_000 });

    const { data } = await adminClient()
      .from('lesson_packages')
      .select('teacher_id, lesson_count, price_cents, is_active')
      .eq('name', `${NAME} edit`)
      .single();
    expect(data).toEqual({
      teacher_id: owner.id,
      lesson_count: 4,
      price_cents: 50050,
      is_active: false,
    });
  });

  test('an unpaid package can be withdrawn and changes nothing', async ({ page }) => {
    await signInAsPerson(page, owner);
    await openBillingTab(page);
    expect(await balanceOf(page)).toBe(BALANCE);

    await sellPackage(page);
    const pending = page
      .getByTestId('purchase-row')
      .filter({ hasText: NAME })
      .filter({ has: page.getByTestId('purchase-cancel') });
    await expect(pending.getByTestId('purchase-cancel')).toBeEnabled({ timeout: 15_000 });
    await pending.getByTestId('purchase-cancel').click();
    await expect(pending).toHaveCount(0, { timeout: 15_000 });
    expect(await balanceOf(page)).toBe(BALANCE);
  });

  test("the parent sees the child's balance and the package to pay", async ({ page }, testInfo) => {
    await insertRow(adminClient(), 'package_purchases', {
      teacher_id: owner.id,
      student_id: student.id,
      payer_id: student.id,
      description: UNPAID,
      lesson_count: 4,
      amount_cents: 48000,
      invoice_status: 'skipped',
    });

    await signInAsPerson(page, parent);
    await page.goto('/dashboard');
    const card = page.getByTestId('billing-home-card');
    await expect(card).toBeVisible({ timeout: 15_000 });
    expect(await balanceOf(page)).toBe(BALANCE);

    await card.getByRole('link').click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/billing\\?child=${student.id}`));
    await expect(page.getByTestId('family-billing')).toBeVisible({ timeout: 15_000 });
    expect(await balanceOf(page)).toBe(BALANCE);
    await expect(page.getByTestId('family-open-purchase').filter({ hasText: UNPAID })).toHaveCount(
      1
    );
    await page.screenshot({ path: testInfo.outputPath('08-parent-billing.png'), fullPage: true });
  });

  test('the admin opening the billing page gets the Finanse page, not the family view', async ({
    page,
  }) => {
    await signInAsPerson(page, owner);
    await page.goto('/dashboard/billing');
    await expect(page.getByTestId('teacher-finance')).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/dashboard\/billing$/);
    await expect(page.getByTestId('family-billing')).toHaveCount(0);
  });

  test('a teacher who is not an admin finds no billing', async ({ page, loginAs }) => {
    test.setTimeout(90_000);
    const db = adminClient();
    const [teacherId, taughtId] = await Promise.all([getTeacherId(db), getStudentId(db)]);
    const { data: teacher } = await db
      .from('profiles')
      .select('is_admin')
      .eq('id', teacherId)
      .single();
    expect(teacher?.is_admin, 'the shared teacher is not an admin').toBe(false);

    await loginAs('teacher');
    await page.goto('/dashboard/billing');
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15_000 });

    await page.goto('/dashboard/settings?tab=billing');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Profile');
    await expect(page.locator('a[href="/dashboard/settings?tab=billing"]')).toHaveCount(0);

    await page.goto(`/dashboard/users/${taughtId}?tab=billing`);
    await expect(page.getByRole('tab').first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('tab', { name: 'Billing' })).toHaveCount(0);
    await expect(page.getByTestId('student-billing')).toHaveCount(0);

    for (const form of ['/dashboard/users/new', `/dashboard/users/${taughtId}/edit`]) {
      await page.goto(form);
      await expect(page.getByTestId('student-card-billing')).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId('lesson-rate-input')).toHaveCount(0);
    }
  });
});
