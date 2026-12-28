import { test, expect } from '../../fixtures';
import { createOwnAccount, type OwnAccount } from '../../helpers/own-account';
import { adminClient } from '../../helpers/seed-ids';

/**
 * The admin carries out a student's request to delete their account once the
 * 30-day term is over. Asking for it is `settings/account-deletion.spec.ts`.
 */
const RUN = Date.now();
const DAY_MS = 86_400_000;

test.describe('Account deletion requests', { tag: ['@admin', '@users'] }, () => {
  let due: OwnAccount;
  let waiting: OwnAccount;

  const requestedDaysAgo = async (account: OwnAccount, days: number) => {
    const { error } = await adminClient()
      .from('profiles')
      .update({ deletion_requested_at: new Date(Date.now() - days * DAY_MS).toISOString() })
      .eq('id', account.profileId);
    if (error) throw error;
  };

  test.beforeAll(async () => {
    due = await createOwnAccount(RUN, 'deletiondue', { is_student: true });
    waiting = await createOwnAccount(RUN, 'deletionwait', { is_student: true });
    await requestedDaysAgo(due, 31);
    await requestedDaysAgo(waiting, 3);
  });

  test.afterAll(async () => {
    const db = adminClient();
    // By id: a carried-out request clears the name and the address.
    for (const account of [due, waiting]) {
      const { data } = await db
        .from('profiles')
        .select('user_id')
        .eq('id', account.profileId)
        .maybeSingle();
      if (data?.user_id) await db.auth.admin.deleteUser(data.user_id);
      // The outcome row holds on to its profile (`on delete restrict`), so it goes first.
      const outcome = await db
        .from('account_deletion_outcomes')
        .delete()
        .eq('profile_id', account.profileId);
      expect(outcome.error, 'outcome cleanup').toBeNull();
      const profile = await db.from('profiles').delete().eq('id', account.profileId);
      expect(profile.error, 'profile cleanup').toBeNull();
    }
  });

  test('a request past its term is carried out; a fresh one has to wait', async ({
    page,
    loginAs,
  }) => {
    await loginAs('admin');
    await page.goto('/dashboard/users/deletion-requests');
    await page.waitForLoadState('networkidle');
    const row = (tag: string) => page.locator('.ui-row').filter({ hasText: `Flow ${tag} ${RUN}` });
    await expect(row('deletionwait')).toBeVisible({ timeout: 15_000 });
    await expect(row('deletionwait').getByRole('button', { name: 'Carry out' })).toHaveCount(0);

    await row('deletiondue').getByRole('button', { name: 'Carry out' }).click();
    const dialog = page.getByRole('alertdialog');
    const confirm = dialog.getByRole('button', { name: 'Carry out' });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel('Type DELETE to confirm').fill('DELETE');
    await confirm.click();
    await expect(page.getByText('Request carried out')).toBeVisible({ timeout: 20_000 });

    const { data } = await adminClient()
      .from('profiles')
      .select('full_name, email, user_id')
      .eq('id', due.profileId)
      .single();
    expect(data?.full_name).toBe('Usunięty użytkownik');
    expect(data?.user_id).toBeNull();
    expect(data?.email ?? '').not.toContain(String(RUN));
  });
});
