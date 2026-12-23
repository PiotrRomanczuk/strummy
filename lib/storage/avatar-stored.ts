import 'server-only';
import { createClient } from '@/lib/supabase/server';

/** The caller's stored picture address (RLS: own row), `null` when none or unreadable. */
export async function storedAvatarUrl(authUserId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('profiles')
    .select('avatar_url')
    .eq('user_id', authUserId)
    .maybeSingle();
  return data?.avatar_url ?? null;
}
