import type { Page } from '@playwright/test';

import { test, expect } from '../fixtures';
import { purgeAccountsByToken } from '../helpers/purge';
import { adminClient } from '../helpers/seed-ids';

/**
 * F13 — the money loop: price list → sale → payment → lessons held → the student
 * reads the same balance and what to pay (BIL-13, OpenProject #99). inFakt is not
 * configured here, so invoices are `skipped`.
 *
 * A teacher and a student of its own: the loop changes the teacher's billing
 * settings, and `billing.spec.ts` changes those of the shared role account.
 */
const RUN = Date.now();
// Built at runtime from the run id; not a credential.
const PASSPHRASE = ['FlowBill', String(RUN), 'Aa1!'].join('-');
const PACKAGE = `Flow Package ${RUN}`;
const TRANSFER = `Flow account ${RUN}`;
type Person = { email: string; id: string };

test.describe('F13 billing', { tag: ['@flow'] }, () => {
  test.describe.configure({ mode: 'serial' });
  test.setTimeout(90_000);
  let teacher: Person;
  let student: Person;
  let lessonIds: string[] = [];

  const createPerson = async (label: string, roles: Record<string, boolean>): Promise<Person> => {
    const db = adminClient();
    const email = `e2e.flowbill.${label}.${RUN}@dev.local`;
    const { data, error } = await db.auth.admin.createUser({
      email,
      password: PASSPHRASE,
      email_confirm: true,
      user_metadata: { full_name: `Flow Bill ${label} ${RUN}` },
    });
    if (error || !data.user) throw new Error(`createUser(${label}): ${error?.message}`);
    const { data: profile, error: profileError } = await db
      .from('profiles')
      .update({ is_student: false, ...roles, is_development: false, onboarding_completed: true })
      .eq('user_id', data.user.id)
      .select('id')
      .single();
    if (profileError) throw new Error(`profile(${label}): ${profileError.message}`);
    return { email, id: profile.id };
  };
  const signIn = async (page: Page, person: Person) => {
    await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
    await page.getByTestId('signin-email').fill(person.email);
    await page.getByTestId('signin-password').fill(PASSPHRASE);
    await page.getByTestId('signin-button').click();
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
  };
  const openBillingTab = async (page: Page) => {
    await page.goto(`/dashboard/users/${student.id}`);
    await page.getByRole('tab', { name: 'Billing' }).click();
    await expect(page.getByTestId('sell-package')).toBeEnabled({ timeout: 15_000 });
  };
  const sellPackage = async (page: Page) => {
    const option = page.locator('#sell-package option', { hasText: PACKAGE });
    await page.locator('#sell-package').selectOption((await option.getAttribute('value')) ?? '');
    await page.getByTestId('sell-package').click();
  };
  const expectBalance = (page: Page, lessons: number) =>
    expect(page.getByTestId('student-billing-balance')).toHaveAttribute(
      'data-balance',
      String(lessons),
      { timeout: 15_000 }
    );

  test.beforeAll(async () => {
    teacher = await createPerson('teacher', { is_teacher: true });
    student = await createPerson('student', { is_student: true });
    // Three lessons that already took place and wait for the teacher's answer.
    const { data, error } = await adminClient()
      .from('lessons')
      .insert(
        [30, 20, 10].map((minutesAgo) => ({
          teacher_id: teacher.id,
          student_id: student.id,
          title: `Flow Billing ${RUN}`,
          scheduled_at: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
          status: 'SCHEDULED',
        }))
      )
      .select('id');
    if (error) throw new Error(`lessons: ${error.message}`);
    lessonIds = data.map((lesson) => lesson.id);
  });

  test.afterAll(async () => {
    const db = adminClient();
    const people = [teacher?.id, student?.id].filter(Boolean);
    for (const table of ['package_purchases', 'lesson_credit_entries', 'lessons']) {
      const { error } = await db.from(table).delete().in('teacher_id', people);
      if (error) throw new Error(`purge ${table}: ${error.message}`);
    }
    // Packages, settings, links and notices go with the accounts.
    await purgeAccountsByToken(RUN);
  });

  test('F13.1 teacher sets the price list and where to send a transfer', async ({ page }) => {
    await signIn(page, teacher);
    await page.goto('/dashboard/settings?tab=billing');
    await page
      .getByRole('button', { name: /new package/i })
      .first()
      .click({ timeout: 15_000 });
    const form = page.getByTestId('package-add-form');
    await form.getByLabel('Name').fill(PACKAGE);
    await form.getByLabel('Lessons').fill('2');
    await form.getByLabel(/price/i).fill('240');
    await form.getByLabel('Valid for (days)').fill('60');
    await form.getByRole('button', { name: 'Add package' }).click();
    const row = page.getByTestId('billing-package-row').filter({ hasText: PACKAGE });
    await expect(row).toContainText('valid 60 days from payment', { timeout: 15_000 });

    const terms = page.getByTestId('billing-terms');
    await terms.locator('#billing-transfer').fill(TRANSFER);
    await terms.getByRole('button', { name: 'Save' }).click();
    await expect(terms.getByRole('status')).toBeVisible({ timeout: 15_000 });
  });

  test('F13.2 teacher sells the package and records the payment', async ({ page }) => {
    await signIn(page, teacher);
    await openBillingTab(page);
    await expectBalance(page, 0);
    await sellPackage(page);
    const row = page.getByTestId('purchase-row').filter({ hasText: PACKAGE });
    await expectBalance(page, 0); // Nothing is credited before the money arrives.
    await row.getByTestId('purchase-mark-paid').click();
    await expectBalance(page, 2);
    await expect(row).toContainText('valid until');
  });

  test('F13.3 each lesson held takes one, also below zero', async ({ page }) => {
    await signIn(page, teacher);
    await page.goto('/dashboard/calendar');
    for (const id of lessonIds) {
      const awaiting = page
        .getByTestId('attendance-awaiting-row')
        .filter({ has: page.locator(`a[href$="${id}"]`) });
      await expect(awaiting.getByTestId('attendance-held')).toBeEnabled({ timeout: 15_000 });
      await awaiting.getByTestId('attendance-held').click();
      await expect(awaiting).toHaveCount(0, { timeout: 15_000 });
    }
    await openBillingTab(page);
    await expectBalance(page, -1);
    await sellPackage(page); // The next package, still to be paid.
    await expect(page.getByTestId('purchase-mark-paid')).toHaveCount(1, { timeout: 15_000 });
  });

  test('F13.4 student sees the same balance, what to pay and where', async ({ page }) => {
    await signIn(page, student);
    await page.goto('/dashboard/billing');
    await expectBalance(page, -1);
    await expect(page.getByTestId('student-billing-balance')).toHaveText('1 lesson to pay for');
    const open = page.getByTestId('family-open-purchase');
    await expect(open).toHaveCount(1);
    await expect(open).toContainText(PACKAGE);
    await expect(page.getByTestId('family-billing')).toContainText(TRANSFER);
    await expect(page.getByTestId('ledger-row')).toHaveCount(4);
  });
});
