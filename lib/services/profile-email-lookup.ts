import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

type Client = SupabaseClient<Database>;

/**
 * The one spelling of an address Strummy stores and compares: trimmed and
 * lower-cased, the way GoTrue stores `auth.users.email`. `invite_email` is
 * plain `text`, so a teacher typing `Jan.Kowalski@…` used to store an address
 * the signup claim never matched (OpenProject 1491). The database normalises
 * it too (`profiles_normalize_invite_email` trigger); this keeps lookups and
 * writes in step with it.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export interface EmailProfileMatch {
  id: string;
  is_student: boolean | null;
  is_parent: boolean | null;
}

/**
 * The profile whose real (`email`, citext) or invited (`invite_email`) address
 * is `email`, compared normalised. The real address wins when both exist.
 *
 * Two exact lookups rather than one `.or()` filter: inside a PostgREST filter a
 * `,` or `)` in the address would change which rows match.
 *
 * Returns any kind of profile — callers that need a student check `is_student`
 * and refuse otherwise: creating a new shadow for an address another profile
 * already holds is what produced duplicate students (OpenProject 1492).
 * Lookup errors throw: treating them as "no match" also created duplicates.
 */
export async function findProfileByEmail(
  client: Client,
  email: string
): Promise<EmailProfileMatch | null> {
  const needle = normalizeEmail(email);
  if (!needle) return null;

  for (const column of ['email', 'invite_email'] as const) {
    const { data, error } = await client
      .from('profiles')
      .select('id, is_student, is_parent')
      .eq(column, needle)
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(`Profile lookup by ${column} failed: ${error.message}`);
    if (data) return data;
  }
  return null;
}
