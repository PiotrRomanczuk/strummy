import { test, expect } from '../../fixtures';
import { purgeAccountsByToken } from '../../helpers/purge';
import { adminClient } from '../../helpers/seed-ids';

/**
 * A student asks for their account to be deleted in settings, sees the
 * request recorded, and withdraws it (the danger zone of Settings · Profile).
 *
 * The card's texts are being rewritten (privacy wording), so this asserts
 * state, not sentences: the request button, the confirmation dialog, the
 * recorded state with its withdraw button, and `deletion_requested_at` in the
 * database. A throwaway student is made in `beforeAll` and deleted in
 * `afterAll` (the account, with its profile): the shared student account is
 * never asked to delete itself.
 */
const TOKEN = Date.now();
const EMAIL = `e2e-deletion-${TOKEN}@example.test`;
// Run-scoped throwaway credential, built at runtime (GitGuardian flags literal patterns).
const PASSPHRASE = ['Del', String(TOKEN), 'pw!'].join('-');

test.describe('Settings: account deletion request', { tag: ['@student', '@users'] }, () => {
  let authId = '';
  let profileId = '';

  const requestedAt = async () =>
    (
      await adminClient()
        .from('profiles')
        .select('deletion_requested_at')
        .eq('id', profileId)
        .single()
    ).data?.deletion_requested_at ?? null;

  test.beforeAll(async () => {
    const db = adminClient();
    const { data, error } = await db.auth.admin.createUser({
      email: EMAIL,
      password: PASSPHRASE,
      email_confirm: true,
      user_metadata: { first_name: 'E2E', last_name: `Deletion ${TOKEN}` },
    });
    if (error || !data.user) throw new Error(`createUser failed: ${error?.message}`);
    authId = data.user.id;
    // The profile's own id is a fresh uuid, so look it up by user_id.
    const { data: profile, error: seedError } = await db
      .from('profiles')
      .update({
        full_name: `E2E Deletion ${TOKEN}`,
        is_student: true,
        is_teacher: false,
        is_admin: false,
        is_development: false,
        onboarding_completed: true,
      })
      .eq('user_id', authId)
      .select('id')
      .single();
    if (seedError || !profile) throw new Error(`profile seed failed: ${seedError?.message}`);
    profileId = profile.id as string;
  });

  test.afterAll(async () => {
    // The profile goes with the account; the token catches a half-made one.
    if (authId) await adminClient().auth.admin.deleteUser(authId);
    await purgeAccountsByToken(TOKEN);
  });

  test('a student requests deletion, sees it recorded, and withdraws it', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
    await page.locator('[data-testid="signin-email"]').fill(EMAIL);
    await page.locator('[data-testid="signin-password"]').fill(PASSPHRASE);
    await page.locator('[data-testid="signin-button"]').click();
    await page.waitForURL('**/dashboard**', { timeout: 60_000, waitUntil: 'domcontentloaded' });

    await page.goto('/dashboard/settings', { waitUntil: 'domcontentloaded' });
    const card = page.locator('section[data-slot="settings-card"][data-tone="danger"]');
    // The request button opens the confirmation dialog (an alert dialog trigger).
    const request = card.locator('button[aria-haspopup="dialog"]');
    const recorded = card.locator('[data-slot="alert"]');
    await expect(request).toBeVisible({ timeout: 30_000 });
    await expect(recorded).toHaveCount(0);

    // Before hydration a click does not open the dialog; press until it does.
    const dialog = page.getByRole('alertdialog');
    await expect(async () => {
      if (!(await dialog.isVisible())) await request.click();
      await expect(dialog).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    // The text is longer than a small phone, so the window has to scroll to its
    // buttons. Set here because CI runs this on a desktop screen only.
    const screen = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 568 });
    // The footer holds "keep" first and "confirm" last.
    await dialog.locator('[data-slot="alert-dialog-footer"] button').last().click();
    if (screen) await page.setViewportSize(screen);

    await expect(recorded).toBeVisible({ timeout: 15_000 });
    await expect(request).toHaveCount(0);
    await expect.poll(requestedAt, { timeout: 10_000 }).not.toBeNull();

    // The request is stored, not only shown: a fresh load shows the same state.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(recorded).toBeVisible({ timeout: 30_000 });
    const withdraw = card.getByRole('button');
    await expect(withdraw).toHaveCount(1);

    await expect(async () => {
      if (await withdraw.isVisible()) await withdraw.click();
      await expect(request).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect(recorded).toHaveCount(0);
    await expect.poll(requestedAt, { timeout: 10_000 }).toBeNull();
  });
});
