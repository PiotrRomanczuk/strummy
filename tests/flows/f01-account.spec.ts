import { test, expect } from '../fixtures';
import {
  extractFirstLink,
  extractVerifyLink,
  fetchMessageBody,
  waitForEmail,
} from '../helpers/mailpit';
import { adminClient, teacherEmail } from '../helpers/seed-ids';
import { removeTeacherLead } from '../helpers/teacher-lead';

/** Subject of the password mail: English template or the Polish "Ustaw hasło do Strummy". */
const RESET_SUBJECT = /reset|password|hasło/i;
const RUN = Date.now();
// Not "E2E …": the global teardown deletes those by name mid-run (see F02).
const NEW_TEACHER_EMAIL = `flow.teacher.${RUN}@dev.local`;
// Built at runtime from the run id; not a credential.
const NEW_TEACHER_PASSPHRASE = ['Flow', String(RUN), 'Tt1!'].join('-');

/**
 * F01 — Account: sign in, reset password, sign out.
 * See tests/flows/README.md for the three step states.
 */
test.describe('F01 account', { tag: ['@flow'] }, () => {
  test('F01.1 teacher and student sign in and land on their dashboards', async ({
    page,
    loginAs,
  }) => {
    await loginAs('teacher');
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('main').first()).toBeVisible();

    await loginAs('student');
    await expect(page).toHaveURL(/\/dashboard/);
    // Students never get the teaching nav.
    await expect(page.locator('a[href="/dashboard/users"]')).toHaveCount(0);
  });

  test('F01.2 a wrong password is refused with a visible message', async ({ page }) => {
    await page.goto('/sign-in');
    // A fresh address: refusals of one address are rate limited with another message.
    await page.getByTestId('signin-email').fill(`nobody.${Date.now()}@dev.local`);
    await page.getByTestId('signin-password').fill('definitely-wrong');
    await page.getByTestId('signin-button').click();
    // Not by role "alert": Next puts an empty one (the route announcer) on every page.
    await expect(page.getByTestId('signin-alerts')).toContainText('Invalid email or password', {
      timeout: 15_000,
    });
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test('F01.3 forgot-password sends and shows the inbox state', async ({ page }) => {
    // GoTrue on the dev stack delivers to Mailpit (API port + 3). The inbox is
    // shared with every other spec on the stack, so wait for a message newer
    // than this request instead of wiping it.
    const requestedAt = Date.now();
    await page.goto('/forgot-password');
    await page.getByLabel('Email').fill(teacherEmail());
    await page.getByRole('button', { name: 'Send reset link' }).click();

    await expect(page.getByTestId('forgot-sent')).toContainText('Check your inbox.', {
      timeout: 15_000,
    });
    await expect(page.getByTestId('forgot-sent')).toContainText(teacherEmail());

    // Subject "Ustaw hasło do Strummy" since 2026-12-06 (#2712); the old English
    // one stays accepted until each stack is rebuilt from config.toml.
    const subject = RESET_SUBJECT;
    const mail = await waitForEmail(teacherEmail(), 20_000, requestedAt - 2_000, subject);
    expect(mail.Subject).toMatch(subject);
    const { html, text } = await fetchMessageBody(mail.ID);
    const link = extractFirstLink(text || html);
    expect(link, 'the reset email carries a link').toMatch(/^https?:\/\//);
  });

  test.describe('F01.3b reset link to a new password', () => {
    const RESET_EMAIL = `flow.reset.${RUN}@dev.local`;
    const OLD_PASSPHRASE = ['Flow', String(RUN), 'Old1!'].join('-');
    const NEW_PASSPHRASE = ['Flow', String(RUN), 'New2!'].join('-');
    let authUserId: string | null = null;

    test.beforeAll(async () => {
      // Its own account: resetting a shared role account would break every other spec.
      const { data, error } = await adminClient().auth.admin.createUser({
        email: RESET_EMAIL,
        password: OLD_PASSPHRASE,
        email_confirm: true,
        user_metadata: { full_name: `Flow Reset ${RUN}` },
      });
      expect(error).toBeNull();
      authUserId = data.user?.id ?? null;
    });

    test.afterAll(async () => {
      if (!authUserId) return;
      const db = adminClient();
      await db.from('profiles').delete().eq('user_id', authUserId);
      await db.auth.admin.deleteUser(authUserId);
    });

    test('F01.3b the mailed link opens the new-password form and the new password signs in', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      const requestedAt = Date.now();
      await page.goto('/forgot-password');
      await page.getByLabel('Email').fill(RESET_EMAIL);
      await page.getByRole('button', { name: 'Send reset link' }).click();
      // By test id: the Next dev indicator is a second role=status on the page.
      await expect(page.getByTestId('forgot-sent')).toContainText('Check your inbox.', {
        timeout: 15_000,
      });

      const mail = await waitForEmail(RESET_EMAIL, 20_000, requestedAt - 2_000, RESET_SUBJECT);
      const { html, text } = await fetchMessageBody(mail.ID);
      const link = extractVerifyLink(text || html);
      expect(link, 'the reset email carries a verify link').not.toBeNull();

      // GoTrue redirects only to origins on its allow-list (localhost:3000 on the
      // dev stack) and falls back to its site URL for any other, while the app
      // under test may run elsewhere (port 3200 on the runner). Take the
      // fragment from the redirect to this app, in a context that did not ask
      // for the mail: a phone. It lands on the home page, as it does while the
      // form is not on the allow-list, and must be taken to the form.
      const verified = await fetch(link!, { redirect: 'manual' });
      const location = verified.headers.get('location') ?? '';
      const { hash } = new URL(location, 'http://gotrue.invalid');
      expect(hash, `GoTrue redirected with a session (status ${verified.status})`).toContain(
        'type=recovery'
      );
      await page.context().clearCookies();
      await page.goto(`/${hash}`);
      await expect(page).toHaveURL(/\/reset-password/, { timeout: 30_000 });
      await expect(page.getByLabel('New Password', { exact: true })).toBeVisible({
        timeout: 30_000,
      });

      // The mail opened once more, now used up: this browser goes on with the form.
      const again = await fetch(link!, { redirect: 'manual' });
      const used = new URL(again.headers.get('location') ?? '', 'http://gotrue.invalid').hash;
      expect(used).toContain('otp_expired');
      await page.goto('about:blank');
      await page.goto(`/reset-password${used}`);
      await page.getByLabel('New Password', { exact: true }).fill(NEW_PASSPHRASE);
      await page.getByLabel('Confirm Password', { exact: true }).fill(NEW_PASSPHRASE);
      await page.locator('form button[type="submit"]').click();
      await expect(page.getByText('Password reset successfully')).toBeVisible({
        timeout: 15_000,
      });

      await page.goto('/auth/signout');
      await page.waitForURL(/\/sign-in|\/$/, { timeout: 20_000 });
      await page.goto('/sign-in');
      await page.getByTestId('signin-email').fill(RESET_EMAIL);
      await page.getByTestId('signin-password').fill(NEW_PASSPHRASE);
      await page.getByTestId('signin-button').click();
      await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), { timeout: 30_000 });
    });
  });

  test('F01.4 sign-out ends the session (no sb- cookie survives)', async ({ page, loginAs }) => {
    await loginAs('student');
    await page.goto('/auth/signout');
    await page.waitForURL(/\/sign-in|\/$/, { timeout: 20_000 });
    const cookies = await page.context().cookies();
    expect(cookies.filter((c) => c.name.startsWith('sb-'))).toEqual([]);
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test.describe('F01.5 teacher onboarding', () => {
    let authUserId: string | null = null;
    let isSubmitted = false;

    test.beforeAll(async () => {
      const { data, error } = await adminClient().auth.admin.createUser({
        email: NEW_TEACHER_EMAIL,
        password: NEW_TEACHER_PASSPHRASE,
        email_confirm: true,
        user_metadata: { full_name: `Flow Teacher ${RUN}` },
      });
      expect(error).toBeNull();
      authUserId = data.user?.id ?? null;
    });

    test.afterAll(async () => {
      if (!authUserId) return;
      const db = adminClient();
      // teacher_settings cascades from the profile; the teacher request is a
      // teacher_leads row keyed by the e-mail.
      const leads = () => db.from('teacher_leads');
      await removeTeacherLead(
        {
          exists: async () =>
            !!(await leads().select('email').eq('email', NEW_TEACHER_EMAIL)).data?.length,
          remove: async () => {
            await leads().delete().eq('email', NEW_TEACHER_EMAIL);
          },
        },
        { submitted: isSubmitted }
      );
      await db.from('profiles').delete().eq('user_id', authUserId);
      await db.auth.admin.deleteUser(authUserId);
    });

    // 1490: the wizard never grants the teacher role — anyone with an auth
    // account reaches it. "I teach" files a request; an admin grants the role.
    test('F01.5 a new account requests teacher access through the wizard and waits for an admin', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await page.goto('/sign-in');
      await page.getByTestId('signin-email').fill(NEW_TEACHER_EMAIL);
      await page.getByTestId('signin-password').fill(NEW_TEACHER_PASSPHRASE);
      await page.getByTestId('signin-button').click();
      await page.waitForURL((url) => !url.pathname.startsWith('/sign-in'), { timeout: 30_000 });
      await page.goto('/onboarding', { waitUntil: 'domcontentloaded', timeout: 60_000 });

      // The radio only flips once React owns the page (hydration gate).
      const teacherRole = page.getByRole('radio', { name: /I teach guitar/ });
      await expect(teacherRole).toBeVisible({ timeout: 45_000 });
      await expect(async () => {
        await teacherRole.click();
        await expect(teacherRole).toHaveAttribute('aria-checked', 'true', { timeout: 1_000 });
      }).toPass({ timeout: 30_000 });
      // Invites go through the roster (add a student with an e-mail, F02), so the
      // wizard no longer collects addresses it never sends.
      await expect(page.getByText('Invite students')).toHaveCount(0);

      const next = page.getByRole('button', { name: /Continue/ });
      await next.click();
      await page.getByLabel('Your name').fill(`Flow Teacher ${RUN}`);
      await next.click();
      // Studio is the last question step: its button is "Finish setup".
      await page.getByLabel('Studio name').fill(`Flow Studio ${RUN}`);
      await expect(page.getByLabel('Student emails')).toHaveCount(0);
      isSubmitted = true;
      await page.getByRole('button', { name: /Finish setup/ }).click();
      const db = adminClient();
      await expect
        .poll(
          async () =>
            (
              await db
                .from('profiles')
                .select('onboarding_completed')
                .eq('user_id', authUserId!)
                .single()
            ).data?.onboarding_completed,
          { timeout: 30_000 }
        )
        .toBe(true);
      const { data: profile } = await db
        .from('profiles')
        .select('id, is_teacher, is_student, is_admin, onboarding_completed')
        .eq('user_id', authUserId!)
        .single();
      expect(profile).toMatchObject({
        is_teacher: false,
        is_student: false,
        is_admin: false,
        onboarding_completed: true,
      });
      // The studio answers wait for the admin who approves the request.
      const { data: studio } = await db
        .from('teacher_settings')
        .select('studio_name')
        .eq('profile_id', profile!.id)
        .single();
      expect(studio?.studio_name).toBe(`Flow Studio ${RUN}`);
      // Filed after the account is marked onboarded, so poll for it too.
      await expect
        .poll(
          async () =>
            (
              await db
                .from('teacher_leads')
                .select('source')
                .eq('email', NEW_TEACHER_EMAIL)
                .maybeSingle()
            ).data?.source,
          { timeout: 30_000 }
        )
        .toBe('onboarding');

      // Pending: the dashboard sends the account back to the approval notice.
      await page.goto('/dashboard', { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await expect(page.getByTestId('onboarding-pending')).toBeVisible({ timeout: 30_000 });

      // An admin grants the role → the account reaches the teacher dashboard.
      await db.from('profiles').update({ is_teacher: true }).eq('id', profile!.id);
      await page.goto('/onboarding', { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
    });
  });
});
