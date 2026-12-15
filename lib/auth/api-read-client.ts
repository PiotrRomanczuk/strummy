import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import type { ApiAuthed } from '@/lib/auth/withApiAuth';

type ReadClient = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  /**
   * A profile id the caller's queries must be limited to (`teacher_id` or
   * `student_id`), or null when RLS already limits them.
   */
  ownerScope: string | null;
};

/**
 * The client a read endpoint that accepts API keys should query with.
 *
 * A session request uses the cookie client, so RLS decides visibility
 * (ADR-0001). An API key carries no Supabase session: the cookie client is
 * anonymous there and every RLS-guarded read came back empty (#3735). Key
 * requests therefore get the service client AND an owner scope the caller
 * must apply — the caller's own rows only, never wider than RLS would allow.
 * Admins are not scoped, as under RLS.
 */
export async function apiReadClient(authed: ApiAuthed): Promise<ReadClient> {
  if (authed.via !== 'api-key') return { supabase: await createClient(), ownerScope: null };
  return {
    supabase: createAdminClient(),
    ownerScope: authed.roles.isAdmin ? null : authed.profileId,
  };
}
