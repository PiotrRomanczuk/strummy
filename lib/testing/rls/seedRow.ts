import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * Insert one fixture row with the service role and return its id. Throws on
 * any error, so a broken seed fails `beforeAll` loudly instead of leaving the
 * suite to assert against data that is not there.
 */
export async function seedRow(
  service: SupabaseClient,
  table: string,
  values: Record<string, unknown>
): Promise<string> {
  const { data, error } = await service.from(table).insert(values).select('id').single();
  if (error || !data) {
    throw new Error(`seed ${table} failed: ${error?.message ?? 'no row returned'}`);
  }
  return (data as { id: string }).id;
}

/** Update fixture rows by id with the service role; throws on any error. */
export async function updateRow(
  service: SupabaseClient,
  table: string,
  id: string,
  values: Record<string, unknown>
): Promise<void> {
  const { error } = await service.from(table).update(values).eq('id', id);
  if (error) throw new Error(`update ${table} ${id} failed: ${error.message}`);
}

/**
 * The unclaimed profile an invite needs: the auth server creates an account
 * only for an address a profile waits for (migration 20261222210000). Call it
 * before `inviteUserByEmail` or a link for a new address (`signUp` is refused
 * for everybody); `auth.admin.createUser` does not need it. The account claims the row, so
 * deleting the auth user removes it. Returns the profile id.
 */
export function seedExpectedInvitee(service: SupabaseClient, email: string): Promise<string> {
  return seedRow(service, 'profiles', { invite_email: email, is_shadow: true });
}
