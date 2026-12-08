/**
 * Saving the own profile and the display language — the real server actions
 * under real sessions (`actAs`), on the dev stack. The update is RLS-scoped to
 * the caller (`profiles_update_own`); every assertion reads the row back with
 * the service role, so a "saved" answer that wrote nothing cannot pass.
 *
 * Covers what the unit test profile-settings.test.ts leaves out: the writes.
 *
 * @see app/actions/profile-settings.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import {
  actAs,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  revalidatedPaths,
} from '@/lib/testing/rls';
import { updateProfileNameAction, updateLocaleAction } from '../profile-settings';

type Login = Awaited<ReturnType<typeof createRlsUser>>;

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

describeIfRls('profile settings actions on the real database', () => {
  const service = createServiceClient();
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let owner: Login;
  let other: Login;

  const profileOf = async (user: Login) => {
    const { data } = await service
      .from('profiles')
      .select('full_name, first_name, locale')
      .eq('id', user.id)
      .single();
    return data as { full_name: string; first_name: string | null; locale: string };
  };

  beforeAll(async () => {
    // Fixture users are demo accounts by default, which the test-account guard blocks.
    owner = await createRlsUser(service, 'student', `profile-owner-${tag}`, {
      is_development: false,
    });
    other = await createRlsUser(service, 'student', `profile-other-${tag}`, {
      is_development: false,
    });
  }, 60_000);

  afterAll(async () => {
    for (const user of [owner, other]) {
      if (user) await service.auth.admin.deleteUser(user.userId);
    }
  });

  it('saves the name of the signed-in owner and touches no one else', async () => {
    const before = await profileOf(other);
    await actAs(owner);

    const result = await updateProfileNameAction(
      {},
      form({ full_name: 'RLS Ada Lovelace', first_name: 'Ada' })
    );

    expect(result).toEqual({ saved: true });
    expect(await profileOf(owner)).toMatchObject({
      full_name: 'RLS Ada Lovelace',
      first_name: 'Ada',
    });
    expect(await profileOf(other)).toEqual(before);
    expect(revalidatedPaths).toContain('/dashboard/settings');
  });

  it('persists the language for the signed-in owner only', async () => {
    const before = await profileOf(other);
    await actAs(owner);

    const result = await updateLocaleAction('pl');

    expect(result).toEqual({});
    expect((await profileOf(owner)).locale).toBe('pl');
    expect(await profileOf(other)).toEqual(before);
  });
});
