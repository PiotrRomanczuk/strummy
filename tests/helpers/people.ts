import type { Page } from '@playwright/test';

import { adminClient } from './seed-ids';

/** A throwaway account; `purgeAccountsByToken(run)` removes it, the run id is in its address. */
export type Person = { id: string; email: string; passphrase: string };

/** Creates a confirmed account with these profile columns, ready to sign in. */
export async function createPerson(
  label: string,
  run: number,
  profile: Record<string, unknown>
): Promise<Person> {
  const db = adminClient();
  const email = `e2e.${label}.${run}@dev.local`;
  // Built at runtime from the run id; not a credential.
  const passphrase = ['E2ePerson', String(run), 'Aa1!'].join('-');
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: passphrase,
    email_confirm: true,
    user_metadata: { full_name: `E2E ${label} ${run}` },
  });
  if (error || !data.user) throw new Error(`createUser(${label}): ${error?.message}`);
  const { data: row, error: profileError } = await db
    .from('profiles')
    .update({ is_student: false, ...profile, is_development: false, onboarding_completed: true })
    .eq('user_id', data.user.id)
    .select('id')
    .single();
  if (profileError) throw new Error(`profile(${label}): ${profileError.message}`);
  return { email, passphrase, id: row.id as string };
}

/** Signs in through the form, after dropping whoever was signed in before. */
export async function signInAsPerson(page: Page, person: Person): Promise<void> {
  await page.context().clearCookies();
  await page.goto('/sign-in', { waitUntil: 'domcontentloaded' });
  await page.getByTestId('signin-email').fill(person.email);
  await page.getByTestId('signin-password').fill(person.passphrase);
  await page.getByTestId('signin-button').click();
  await page.waitForURL(/\/dashboard/, { timeout: 30_000 });
}
