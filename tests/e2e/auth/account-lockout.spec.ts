import { test, expect } from '../../fixtures';
import { createOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { purgeAccountsByToken, purgeByToken } from '../../helpers/purge';
import { adminClient } from '../../helpers/seed-ids';

/**
 * Five wrong passwords lock an account: even the right one is refused until
 * the lock is lifted. The admin's side is `admin/lockout-widget.spec.ts`.
 */
const RUN = Date.now();
const MAX_FAILED_ATTEMPTS = 5;

test.describe('Account lock after wrong passwords', { tag: ['@auth', '@permissions'] }, () => {
  let account: OwnAccount;

  test.beforeAll(async () => {
    account = await createOwnAccount(RUN, 'lockout', { is_student: true });
  });

  test.afterAll(async () => {
    await purgeByToken('auth_rate_limits', 'identifier', RUN);
    await purgeAccountsByToken(RUN);
  });

  test('the right password is refused while the account is locked', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
    await page.waitForLoadState('networkidle');
    const failures = async () => {
      const { data, error } = await adminClient()
        .from('profiles')
        .select('failed_login_attempts')
        .eq('id', account.profileId)
        .single();
      if (error) throw error;
      return data.failed_login_attempts;
    };
    const submit = async (passphrase: string) => {
      await page.getByTestId('signin-email').fill(account.email);
      await page.getByTestId('signin-password').fill(passphrase);
      await page.getByTestId('signin-button').click();
    };

    for (let attempt = 1; attempt <= MAX_FAILED_ATTEMPTS; attempt++) {
      await submit(`wrong-${attempt}-${RUN}`);
      await expect.poll(failures, { timeout: 15_000 }).toBe(attempt);
    }

    await submit(account.passphrase);
    await expect(page.getByText(/temporarily locked/)).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(/\/sign-in/);

    const { error } = await adminClient()
      .from('profiles')
      .update({ failed_login_attempts: 0, locked_until: null })
      .eq('id', account.profileId);
    expect(error).toBeNull();
    await submit(account.passphrase);
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 60_000 });
  });
});
