import 'server-only';

import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Whether this account (auth id) has connected Google, whoever is asking. An
 * admin may save any teacher's lesson, but a session reads only its own
 * integration, hence the admin client. Call it only after checking that the
 * caller may change the lesson. Throws when the row cannot be read: that is not
 * "not connected".
 */
export async function hasConnectedGoogle(authUserId: string): Promise<boolean> {
  const { data, error } = await createAdminClient()
    .from('user_integrations')
    .select('access_token')
    .eq('user_id', authUserId)
    .eq('provider', 'google')
    .maybeSingle();
  if (error) throw new Error(`Google integration not read (${error.code})`);
  return !!data?.access_token;
}
