import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';

/** The caller's stored picture address (RLS: own row), `null` when none or unreadable. */
export async function storedAvatarUrl(
  supabase: Pick<SupabaseClient<Database>, 'from'>,
  authUserId: string
): Promise<string | null> {
  const { data } = await supabase
    .from('profiles')
    .select('avatar_url')
    .eq('user_id', authUserId)
    .maybeSingle();
  return data?.avatar_url ?? null;
}
