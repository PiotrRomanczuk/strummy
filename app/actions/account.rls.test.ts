/**
 * The account-deletion request in settings, on the real dev database:
 * `requestAccountDeletion` stamps `deletion_requested_at` on the caller's own
 * profile and nobody else's, `cancelAccountDeletion` clears it, an anonymous
 * visitor and a demo account are refused, and a signed-in user cannot put the
 * stamp on another person's profile directly either. Every row is read back
 * with the service role.
 *
 * @see app/actions/account.ts
 */
// First: stops the app logger writing system_logs (see the module).
import '@/tests/helpers/no-log-persist';

import { ACTION_UNAUTHORIZED } from '@/lib/auth/action-auth';
import { DELETION_GRACE_PERIOD_DAYS } from '@/lib/auth/account-deletion.constants';
import { TEST_ACCOUNT_MUTATION_ERROR } from '@/lib/auth/test-account-guard';
import {
  actAs,
  actAsAnonymous,
  createRlsUser,
  createServiceClient,
  describeIfRls,
  signInAs,
  updateRow,
} from '@/lib/testing/rls';

import { cancelAccountDeletion, requestAccountDeletion } from './account';

type Login = Awaited<ReturnType<typeof createRlsUser>>;
const DAY_MS = 24 * 60 * 60 * 1000;

describeIfRls('account-deletion request on the real database', () => {
  const service = createServiceClient();
  const tag = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  let owner: Login;
  let other: Login;
  let demo: Login;

  const stampOf = async (user: Login) => {
    const { data, error } = await service
      .from('profiles')
      .select('deletion_requested_at')
      .eq('id', user.id)
      .single();
    if (error) throw new Error(error.message);
    return data.deletion_requested_at as string | null;
  };

  beforeAll(async () => {
    owner = await createRlsUser(service, 'student', `deletion-owner-${tag}`, {
      is_development: false,
    });
    other = await createRlsUser(service, 'student', `deletion-other-${tag}`, {
      is_development: false,
    });
    // createRlsUser makes demo accounts by default.
    demo = await createRlsUser(service, 'student', `deletion-demo-${tag}`);
  }, 60_000);

  afterAll(async () => {
    const failed: string[] = [];
    for (const user of [owner, other, demo]) {
      if (!user) continue;
      const { error } = await service.auth.admin.deleteUser(user.userId);
      if (error) failed.push(`${user.userId}: ${error.message}`);
    }
    if (failed.length > 0) throw new Error(`cleanup failed: ${failed.join('; ')}`);
  }, 60_000);

  it('a signed-in student stamps only their own profile, and cancelling clears it', async () => {
    await actAs(owner);
    const before = Date.now();
    const result = await requestAccountDeletion();

    expect(result).toMatchObject({ success: true, scheduledFor: expect.any(String) });
    const stamp = await stampOf(owner);
    expect(stamp).not.toBeNull();
    const stampedAt = new Date(stamp as string).getTime();
    expect(Math.abs(stampedAt - before)).toBeLessThan(60_000);
    const { scheduledFor } = result as { scheduledFor: string };
    expect(new Date(scheduledFor).getTime() - stampedAt).toBeGreaterThan(
      DELETION_GRACE_PERIOD_DAYS * DAY_MS - 60_000
    );
    expect(new Date(scheduledFor).getTime() - stampedAt).toBeLessThan(
      DELETION_GRACE_PERIOD_DAYS * DAY_MS + 60_000
    );
    expect(await stampOf(other)).toBeNull();

    await expect(cancelAccountDeletion()).resolves.toEqual({
      success: true,
      message: 'Account deletion has been cancelled.',
    });
    expect(await stampOf(owner)).toBeNull();
  });

  it('an anonymous visitor is refused and nothing changes', async () => {
    actAsAnonymous();
    await expect(requestAccountDeletion()).resolves.toEqual({ error: ACTION_UNAUTHORIZED });
    await expect(cancelAccountDeletion()).resolves.toEqual({ error: ACTION_UNAUTHORIZED });
    expect(await stampOf(owner)).toBeNull();
    expect(await stampOf(other)).toBeNull();
  });

  it('a demo account is refused, and its stamp stays as it was', async () => {
    await actAs(demo);
    await expect(requestAccountDeletion()).resolves.toEqual({
      error: TEST_ACCOUNT_MUTATION_ERROR,
    });
    expect(await stampOf(demo)).toBeNull();

    await updateRow(service, 'profiles', demo.id, {
      deletion_requested_at: new Date().toISOString(),
    });
    const stamp = await stampOf(demo);
    await expect(cancelAccountDeletion()).resolves.toEqual({ error: TEST_ACCOUNT_MUTATION_ERROR });
    expect(stamp).not.toBeNull();
    expect(await stampOf(demo)).toBe(stamp);
  });

  it("cancelling clears only the caller's own request", async () => {
    await actAs(other);
    await requestAccountDeletion();
    await actAs(owner);
    await requestAccountDeletion();
    await expect(cancelAccountDeletion()).resolves.toEqual({
      success: true,
      message: 'Account deletion has been cancelled.',
    });

    expect(await stampOf(owner)).toBeNull();
    expect(await stampOf(other)).not.toBeNull();
    await actAs(other);
    await cancelAccountDeletion();
    expect(await stampOf(other)).toBeNull();
  });

  it("a signed-in user cannot set or clear the stamp on another person's profile directly", async () => {
    const client = await signInAs(owner.email, owner.password);
    const stamped = await client
      .from('profiles')
      .update({ deletion_requested_at: new Date().toISOString() })
      .eq('id', other.id)
      .select('id');
    expect(stamped.data ?? []).toHaveLength(0);
    expect(await stampOf(other)).toBeNull();

    await actAs(other);
    await requestAccountDeletion();
    const requested = await stampOf(other);
    const cleared = await client
      .from('profiles')
      .update({ deletion_requested_at: null })
      .eq('id', other.id)
      .select('id');
    expect(cleared.data ?? []).toHaveLength(0);
    expect(await stampOf(other)).toBe(requested);

    await cancelAccountDeletion();
  });
});
