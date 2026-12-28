import 'server-only';

import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import type { TablesUpdate } from '@/types/database.types';

const log = createLogger('profile-own-session');

/**
 * Changes a profile on the signed-in person's own session. The audit log then
 * names who did it; the same write through the admin client is logged as the
 * system's.
 *
 * RLS decides whether it is allowed. Returns false when nothing was changed: a
 * real admin, for one, does not see demo accounts. A caller that has checked
 * the role may then save with the admin client.
 */
export async function updateProfileOnOwnSession(
  profileId: string,
  changes: TablesUpdate<'profiles'>
): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles')
    .update(changes)
    .eq('id', profileId)
    .select('id');
  if (error) log.warn('Could not change a profile on the own session', { code: error.code });
  return !error && data.length > 0;
}
