import type { Browser } from '@playwright/test';

import { test, expect } from '../fixtures';
import { openNav } from '../helpers/dashboard';
import { extractVerifyLink, fetchMessageBody, waitForEmail } from '../helpers/mailpit';
import { adminClient } from '../helpers/seed-ids';

/**
 * F11 — Admin: users list, edit, deactivate (and the sign-in it blocks), lock/unlock,
 * invite a teacher, who sets a password and sees the first steps.
 *
 * Every step works on a throwaway student created in `beforeAll` (auth user +
 * the profile the `handle_new_user` trigger mints for it) and deleted by id in
 * `afterAll`. Deactivating or locking the shared `student@dev.local` would log
 * out every other spec running as that student at the same time.
 */
const RUN = Date.now().toString(36);
const EMAIL = `e2e-flow-f11-${RUN}@example.test`;
const FULL_NAME = `E2E Flow F11 ${RUN}`;
const TEACHER_EMAIL = `e2e-flow-f11-teacher-${RUN}@dev.local`;
const TEACHER_NAME = `Flow Teacher ${RUN}`;
// Run-scoped throwaway credential, built at runtime (GitGuardian flags literal patterns).
// A digit of its own: RUN may have none, and the password form asks for one.
const PASSPHRASE = ['Flow', String(RUN), 'pw9!'].join('-');

test.describe('F11 admin', { tag: ['@flow'] }, () => {
  test.describe.configure({ mode: 'serial' });
  let profileId = '';
  let authId = '';
  let teacherInvitedAt = 0;

  const profile = async () =>
    (
      await adminClient()
        .from('profiles')
        .select('is_active, is_teacher, failed_login_attempts, locked_until')
        .eq('id', profileId)
        .single()
    ).data;

  /**
   * Signs the throwaway student in through the form, in a browser of their own.
   * The caller closes the returned context.
   */
  const signIn = async (browser: Browser) => {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-testid="signin-email"]').fill(EMAIL);
    await page.locator('[data-testid="signin-password"]').fill(PASSPHRASE);
    await page.locator('[data-testid="signin-button"]').click();
    const alerts = page.getByTestId('signin-alerts');
    const onSignIn = () => new URL(page.url()).pathname.startsWith('/sign-in');
    // Done once the form left /sign-in, or says why it did not.
    await expect(async () => {
      expect(!onSignIn() || (await alerts.isVisible())).toBe(true);
    }).toPass({ timeout: 45_000 });
    const outcome: 'signed-in' | 'refused' = onSignIn() ? 'refused' : 'signed-in';
    return { context, page, outcome };
  };

  const signInOutcome = async (browser: Browser): Promise<'signed-in' | 'refused'> => {
    const { context, outcome } = await signIn(browser);
    await context.close();
    return outcome;
  };

  test.beforeAll(async () => {
    const db = adminClient();
    const { data, error } = await db.auth.admin.createUser({
      email: EMAIL,
      password: PASSPHRASE,
      email_confirm: true,
      user_metadata: { first_name: 'E2E', last_name: `Flow F11 ${RUN}` },
    });
    expect(error, `createUser failed: ${error?.message}`).toBeNull();
    authId = data.user!.id;

    // The profile's own id is a fresh uuid (S2), so look it up by user_id.
    const { data: created, error: lookupError } = await db
      .from('profiles')
      .select('id')
      .eq('user_id', authId)
      .single();
    expect(lookupError, `profile lookup failed: ${lookupError?.message}`).toBeNull();
    profileId = created!.id as string;

    // F11.3 locks the account itself: a locked account cannot sign in, and F11.2
    // proves that deactivation (not a lock) is what stops the sign-in.
    const { error: seedError } = await db
      .from('profiles')
      .update({
        full_name: FULL_NAME,
        is_admin: false,
        is_teacher: false,
        is_student: true,
        // The level onboarding writes; the edit form re-sends it on every save
        // (F11.4 proves the Zod schema now accepts it).
        skill_level: 'novice',
      })
      .eq('id', profileId);
    expect(seedError, `profile seed failed: ${seedError?.message}`).toBeNull();
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (profileId) await db.from('profiles').delete().eq('id', profileId);
    if (authId) await db.auth.admin.deleteUser(authId);
    // F11.5 invites a teacher: GoTrue mints the auth user, the trigger the profile.
    const { data: invited } = await db
      .from('profiles')
      .select('id, user_id')
      .eq('email', TEACHER_EMAIL)
      .maybeSingle();
    if (invited) {
      await db.from('profiles').delete().eq('id', invited.id);
      if (invited.user_id) await db.auth.admin.deleteUser(invited.user_id);
    }
  });

  test('F11.1 the users list shows the roster and opens a student', async ({ page, loginAs }) => {
    test.setTimeout(60_000);
    await loginAs('admin');
    await page.goto('/dashboard/users');
    // Filters apply live; the roster is capped at 200 rows, so find the row by search.
    // The search debounces into a `router.replace(?search=…)` — let that
    // navigation land first, or it cancels the row click's navigation.
    await page.locator('input[name="search"]').fill(EMAIL);
    await page.waitForURL(/[?&]search=/, { timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    const row = page.locator(`a[href="/dashboard/users/${profileId}"]`).first();
    await expect(row).toBeVisible({ timeout: 15_000 });
    // The row is one stretched link over the whole row; its name is its aria-label.
    await expect(row).toHaveAccessibleName(FULL_NAME);
    await row.click();
    await expect(page).toHaveURL(new RegExp(`/dashboard/users/${profileId}$`), {
      timeout: 15_000,
    });
    // The name, not the e-mail: a phone header leaves the e-mail out.
    await expect(page.getByRole('heading', { level: 1, name: FULL_NAME })).toBeVisible({
      timeout: 15_000,
    });
  });

  test('F11.2 a deactivated student is sent away and cannot sign in until reactivated', async ({
    page,
    loginAs,
    browser,
  }) => {
    test.setTimeout(180_000);
    // The student is signed in, in a browser of their own, while the admin deactivates them.
    const student = await signIn(browser);
    expect(student.outcome).toBe('signed-in');
    await loginAs('admin');

    await page.goto(`/dashboard/users/${profileId}/edit`);
    const active = page.getByLabel('Active (login enabled)');
    await expect(active).toBeChecked({ timeout: 15_000 });
    // Unticking opens a confirmation; only "Deactivate" flips the toggle.
    await active.click();
    await page.getByRole('button', { name: 'Deactivate' }).click();
    await expect(active).not.toBeChecked();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('✓ Saved')).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await profile())?.is_active, { timeout: 10_000 }).toBe(false);
    // The open session does not survive: the next navigation leaves the dashboard for sign-in.
    try {
      await student.page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
      await expect
        .poll(() => new URL(student.page.url()).pathname, { timeout: 30_000 })
        .toBe('/sign-in');
    } finally {
      await student.context.close();
    }
    // The point of deactivating: the student can no longer sign in.
    expect(await signInOutcome(browser)).toBe('refused');

    // Reactivate from a fresh load of the form, so the saved state is what is shown.
    await page.goto(`/dashboard/users/${profileId}/edit`);
    const inactive = page.getByLabel('Active (login enabled)');
    await expect(inactive).not.toBeChecked({ timeout: 15_000 });
    await inactive.click();
    await expect(inactive).toBeChecked();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('✓ Saved')).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await profile())?.is_active, { timeout: 10_000 }).toBe(true);
    expect(await signInOutcome(browser)).toBe('signed-in');
  });

  test('F11.3 a locked account shows on the dashboard and can be unlocked', async ({
    page,
    loginAs,
  }) => {
    test.setTimeout(60_000);
    // The lock is what the dashboard widget lists (5 failed attempts, 15 minutes).
    const { error: lockError } = await adminClient()
      .from('profiles')
      .update({
        failed_login_attempts: 5,
        locked_until: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      })
      .eq('id', profileId);
    expect(lockError, `lock seed failed: ${lockError?.message}`).toBeNull();
    await loginAs('admin');
    // The admin dashboard fans out into several queries; on a busy dev server
    // its load event can pass 30s. The row assertion below is the real wait.
    await page.goto('/dashboard?view=admin', { waitUntil: 'domcontentloaded', timeout: 60_000 });

    const row = page.getByTestId(`locked-account-${profileId}`);
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row).toContainText('5 failed attempts');

    // A click that lands before hydration is dropped (the button focuses, the
    // handler never runs), so press until the row goes away.
    await expect(async () => {
      const unlock = page.getByTestId(`unlock-account-${profileId}`);
      if (await unlock.isVisible()) await unlock.click();
      await expect(row).not.toBeVisible({ timeout: 8_000 });
    }).toPass({ timeout: 40_000 });
    await expect
      .poll(
        async () => {
          const p = await profile();
          return { failed_login_attempts: p?.failed_login_attempts, locked_until: p?.locked_until };
        },
        { timeout: 10_000 }
      )
      .toEqual({ failed_login_attempts: 0, locked_until: null });
  });

  test("F11.4 edit a student's roles", async ({ page, loginAs }) => {
    test.setTimeout(90_000);
    await loginAs('admin');

    // Grant Teacher. The student intake fields (incl. the seeded `novice`
    // skill level) are re-sent with the roles, which is what used to fail with
    // "Invalid request body" — so a green save here proves that fix too.
    await page.goto(`/dashboard/users/${profileId}/edit`);
    const teacher = page.getByLabel('Teacher', { exact: true });
    await expect(teacher).not.toBeChecked({ timeout: 15_000 });
    await teacher.click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('✓ Saved')).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await profile())?.is_teacher, { timeout: 10_000 }).toBe(true);

    // And revoke it again through the same form.
    await page.goto(`/dashboard/users/${profileId}/edit`);
    const grantedTeacher = page.getByLabel('Teacher', { exact: true });
    await expect(grantedTeacher).toBeChecked({ timeout: 15_000 });
    await grantedTeacher.click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('✓ Saved')).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => (await profile())?.is_teacher, { timeout: 10_000 }).toBe(false);
  });

  test('F11.5 invite a teacher', async ({ page, loginAs }) => {
    test.setTimeout(90_000);
    await loginAs('admin');
    await page.goto('/dashboard/users');
    await page.getByTestId('invite-teacher-open').click();
    await page.getByTestId('invite-teacher-name').fill(TEACHER_NAME);
    await page.getByTestId('invite-teacher-email').fill(TEACHER_EMAIL);
    teacherInvitedAt = Date.now();
    await page.getByTestId('invite-teacher-send').click();
    await expect(page.getByTestId('invite-teacher-sent')).toBeVisible({ timeout: 30_000 });

    const { data } = await adminClient()
      .from('profiles')
      .select('is_teacher, is_student, is_admin, full_name, user_id')
      .eq('email', TEACHER_EMAIL)
      .single();
    expect(data).toMatchObject({
      is_teacher: true,
      is_student: false,
      is_admin: false,
      full_name: TEACHER_NAME,
    });
    // GoTrue minted the auth user for the invite; F11.6 opens the mail.
    expect(data?.user_id).toBeTruthy();
  });

  test('F11.6 the invited teacher sets a password and starts with the first steps', async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    expect(teacherInvitedAt, 'F11.5 did not send the invite').toBeGreaterThan(0);
    const mail = await waitForEmail(TEACHER_EMAIL, 20_000, teacherInvitedAt - 2_000);
    const { html, text } = await fetchMessageBody(mail.ID);
    // Followed without a browser: the stack may redirect to another port (see F02).
    const res = await fetch(extractVerifyLink(text || html)!, { redirect: 'manual' });
    const location = res.headers.get('location') ?? '';
    expect(location).toContain('type=invite');

    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await page.goto(`/accept-invitation${location.slice(location.indexOf('#'))}`, {
        waitUntil: 'domcontentloaded',
      });
      await expect(page.locator('#password')).toBeVisible({ timeout: 45_000 });
      await expect(page.getByTestId('invite-email')).toHaveValue(TEACHER_EMAIL);
      // "About you" comes next for a student only.
      await expect(page.getByTestId('accept-steps')).toHaveCount(0);
      await page.locator('#password').fill(PASSPHRASE);
      await page.locator('#confirmPassword').fill(PASSPHRASE);
      await page.getByRole('button', { name: 'Set Password & Continue' }).click();

      await page.waitForURL(/\/dashboard/, { timeout: 45_000 });
      const steps = page.getByTestId('new-studio');
      await expect(steps).toBeVisible({ timeout: 30_000 });
      await expect(steps.getByRole('link', { name: '+ Add student' })).toBeVisible();
      await steps.getByRole('link', { name: '+ New lesson' }).click();
      await expect(page).toHaveURL(/\/dashboard\/lessons\/new/, { timeout: 30_000 });
    } finally {
      await context.close();
    }
  });

  test('F11.7 the admin reaches the logs from the sidebar', async ({ page, loginAs }) => {
    await loginAs('admin');
    await page.goto('/dashboard');
    // Below `md` the aside is display:none but still in the DOM ahead of the
    // Sheet portal, so `.first()` alone picks the hidden copy: open the drawer
    // and click the visible one (as F08.4).
    await openNav(page);
    await page.locator('[data-nav-item="Logs"]').filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/dashboard\/logs/, { timeout: 15_000 });
    await expect(page.locator('h1').first()).toBeVisible();
    await openNav(page);
    await page.locator('[data-nav-item="Import Logs"]').filter({ visible: true }).first().click();
    await expect(page).toHaveURL(/\/dashboard\/admin\/import-logs/, { timeout: 15_000 });
    await expect(
      page.getByRole('heading', { name: /import logs|dzienniki importu/i })
    ).toBeVisible();
  });

  test('F11.8 a teacher does not see the admin logs in the sidebar', async ({ page, loginAs }) => {
    await loginAs('teacher');
    await page.goto('/dashboard');
    await expect(page.locator('main').first()).toBeVisible();
    await expect(page.locator('[data-nav-item="Logs"]')).toHaveCount(0);
  });
});
