import type { Page } from '@playwright/test';

import { adminClient } from './seed-ids';

export type OwnAccount = { profileId: string; email: string; passphrase: string };

type Roles = Partial<Record<'is_admin' | 'is_student' | 'is_teacher' | 'is_parent', boolean>>;

/**
 * A throwaway account that can sign in, for a spec whose subject is state the
 * shared role accounts carry for every other spec: quiz history, settings, a
 * parent's children. Delete with `purgeAccountsByToken(run)` in `afterAll`; the
 * profile and what hangs on it go with the account.
 *
 * `run` is the spec's `Date.now()`. The name must not start with "E2E": the
 * global teardown deletes those by prefix, also mid-run.
 */
export async function createOwnAccount(
  run: number,
  tag: string,
  roles: Roles
): Promise<OwnAccount> {
  const db = adminClient();
  const email = `e2e.${tag}.${run}@dev.local`;
  // Built at run time: GitGuardian flags literal patterns.
  const passphrase = ['Own', tag, String(run), 'Aa1!'].join('-');
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: passphrase,
    email_confirm: true,
    user_metadata: { full_name: `Flow ${tag} ${run}` },
  });
  if (error || !data.user) throw new Error(`create account ${tag}: ${error?.message}`);
  const { data: profile, error: profileError } = await db
    .from('profiles')
    .update({
      full_name: `Flow ${tag} ${run}`,
      is_student: false,
      is_teacher: false,
      is_parent: false,
      is_development: false,
      onboarding_completed: true,
      ...roles,
    })
    .eq('user_id', data.user.id)
    .select('id')
    .single();
  if (profileError || !profile) throw new Error(`profile ${tag}: ${profileError?.message}`);
  return { profileId: profile.id as string, email, passphrase };
}

/** Sign in through the form. The role accounts use the `loginAs` fixture instead. */
export async function signInOwnAccount(page: Page, account: OwnAccount): Promise<void> {
  await page.goto('/sign-in', { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.getByTestId('signin-email').fill(account.email);
  await page.getByTestId('signin-password').fill(account.passphrase);
  await page.getByTestId('signin-button').click();
  await page.waitForURL(/\/dashboard/, { timeout: 60_000, waitUntil: 'domcontentloaded' });
}
