import 'server-only';
import type { createAdminClient } from '@/lib/supabase/admin';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The same rows with a `profile_id` the foreign key accepts: a profile's id
 * stays, an auth account's id becomes its profile's, anything else becomes
 * null. The log line itself is always kept.
 *
 * Service role on purpose: it runs after a failed service-role insert, outside
 * any request, and returns ids only to the log writer.
 */
export async function resolveProfileIds<T extends { profile_id: string | null }>(
  supabase: ReturnType<typeof createAdminClient>,
  rows: T[]
): Promise<T[]> {
  const ids = [...new Set(rows.map((row) => row.profile_id))].filter(
    (id): id is string => id !== null && UUID.test(id)
  );
  const profileOf = new Map<string, string>();

  if (ids.length > 0) {
    const list = `(${ids.join(',')})`;
    const { data: profiles, error } = await supabase
      .from('profiles')
      .select('id, user_id')
      .or(`id.in.${list},user_id.in.${list}`);
    // The lines still go in, without a person. Nothing is logged: this is the logger.
    if (error) return rows.map((row) => ({ ...row, profile_id: null }));
    for (const { id, user_id } of profiles ?? []) {
      if (user_id) profileOf.set(user_id, id);
    }
    for (const { id } of profiles ?? []) profileOf.set(id, id);
  }

  return rows.map((row) => ({
    ...row,
    profile_id: (row.profile_id && profileOf.get(row.profile_id)) ?? null,
  }));
}
