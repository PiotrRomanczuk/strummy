import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { getRequestContext } from '@/lib/logger/request-context';
import { Database } from '@/types/database.types';
import { getSupabaseAdminConfig } from './config';

/** Read by `public.audit_actor_id()`, which trusts it from the service role only. */
export const AUDIT_ACTOR_HEADER = 'x-strummy-actor';

type AdminClientOptions = {
  forceRemote?: boolean;
  /**
   * `profiles.id` of the person this client works for, as checked on the
   * server: the audit log names them instead of "system". Not needed inside
   * `withApiAuth` and `runAction`, whose request context already holds it.
   */
  actorProfileId?: string;
};

/** Make one per piece of work, never one for the whole module: it carries the person it works for. */
export function createAdminClient({ actorProfileId, ...options }: AdminClientOptions = {}) {
  const { url, serviceRoleKey } = getSupabaseAdminConfig(options);
  const actor = actorProfileId ?? getRequestContext()?.profileId;

  return createClient<Database>(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    global: { headers: actor ? { [AUDIT_ACTOR_HEADER]: actor } : {} },
  });
}
