import { getSupabaseConfig } from '@/lib/supabase/config';

/**
 * Origins the app serves its own avatars from: the Supabase project it is
 * configured for (local and remote, whichever is set). Configuration comes
 * from `getSupabaseConfig`, the one reader of those variables.
 */
export function allowedAvatarOrigins(): string[] {
  const origins = new Set<string>();
  for (const forceRemote of [false, true]) {
    try {
      origins.add(new URL(getSupabaseConfig({ forceRemote }).url).origin);
    } catch {
      // This side is not configured (or its URL is not parseable): no origin from it.
    }
  }
  return [...origins];
}
