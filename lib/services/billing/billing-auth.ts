import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';

/**
 * The billing tables have no write policy for signed-in users, so every write
 * goes through the service role. That makes this check the whole access
 * control: only an admin passes (owner decision 2026-12-29), and it returns their
 * own profile id, the teacher every new package and sale is pinned to.
 *
 * A plain module, not a server action: exported from a `'use server'` file it
 * would become an endpoint anyone could call.
 */
export async function requireBillingTeacher(): Promise<
  { teacherId: string; isAdmin: boolean } | { error: string }
> {
  const { user, profileId, isAdmin, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };
  if (!user || !profileId) return { error: 'Unauthorized' };
  if (!isAdmin) return { error: 'Only an admin can manage billing' };
  return { teacherId: profileId, isAdmin };
}
