import 'server-only';
import type { createAdminClient } from '@/lib/supabase/admin';
import type { TablesInsert } from '@/types/database.types';

export type LogLevelName = 'debug' | 'info' | 'warn' | 'error';

export interface SystemLogRow {
  occurred_at: string;
  level: LogLevelName;
  prefix: string;
  message: string;
  request_id: string | null;
  profile_id: string | null;
  context: Record<string, unknown> | null;
  error: Record<string, unknown> | null;
}

type AdminClient = Pick<ReturnType<typeof createAdminClient>, 'from'>;
type InsertError = { code?: string; message: string };

/** foreign_key_violation, invalid_text_representation (not a uuid at all). */
const BAD_PROFILE_ID = new Set(['23503', '22P02']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The same rows with a `profile_id` the foreign key accepts: a profile's id
 * stays, an auth account's id becomes its profile's, anything else becomes
 * null. The log line itself is always kept.
 *
 * Service role on purpose: it runs after a failed service-role insert, outside
 * any request, and returns ids only to the log writer.
 */
async function resolveProfileIds(
  supabase: AdminClient,
  rows: SystemLogRow[]
): Promise<SystemLogRow[]> {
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

/** Saves the rows; when one names an id that is no profile, repairs them and tries once more. */
export async function insertLogRows(
  supabase: AdminClient,
  rows: SystemLogRow[]
): Promise<InsertError | null> {
  // `context` and `error` are plain JSON, which the generated `Json` type does not see.
  const insert = async (batch: SystemLogRow[]): Promise<InsertError | null> =>
    (await supabase.from('system_logs').insert(batch as TablesInsert<'system_logs'>[])).error;

  const error = await insert(rows);
  if (!error?.code || !BAD_PROFILE_ID.has(error.code)) return error;
  return insert(await resolveProfileIds(supabase, rows));
}
