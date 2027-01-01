import type { SupabaseClient } from '@supabase/supabase-js';
import { FULL_NAME_MAX, deriveFullName } from '@/schemas/shared/profile-name';
import type { Database } from '@/types/database.types';

export type NameFields = { first_name?: string; last_name?: string; full_name?: string };

export type NameUpdate =
  | { fullName: string | null | undefined; error?: undefined }
  | { error: 'invalid' | 'read-failed'; fullName?: undefined };

/**
 * The `full_name` a self-edit stores, shared by the route and the settings
 * action so both write the name the same way. An explicit `full_name` is kept
 * as sent; otherwise it follows first/last like the sign-up trigger does, with
 * the stored row supplying the half that was not sent. `undefined` = leave it.
 */
export async function resolveFullName(
  supabase: Pick<SupabaseClient<Database>, 'from'>,
  authUserId: string,
  fields: NameFields
): Promise<NameUpdate> {
  if (fields.full_name !== undefined) return { fullName: fields.full_name };
  if (fields.first_name === undefined && fields.last_name === undefined) {
    return { fullName: undefined };
  }
  let { first_name: first, last_name: last } = fields;
  if (first === undefined || last === undefined) {
    const { data, error } = await supabase
      .from('profiles')
      .select('first_name, last_name')
      .eq('user_id', authUserId)
      .single();
    if (error || !data) return { error: 'read-failed' };
    first = first ?? data.first_name ?? '';
    last = last ?? data.last_name ?? '';
  }
  const fullName = deriveFullName(first, last);
  if (fullName !== null && fullName.length > FULL_NAME_MAX) return { error: 'invalid' };
  return { fullName };
}
