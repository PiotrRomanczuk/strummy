import type { SupabaseClient } from '@supabase/supabase-js';

import { logger } from '@/lib/logger';

/**
 * The lesson's status before an edit, so that restoring a cancelled lesson can
 * be told from saving a scheduled one. Undefined when it cannot be read.
 */
export async function lessonStatusBefore(
  supabase: SupabaseClient,
  lessonId: string
): Promise<string | undefined> {
  const { data, error } = await supabase
    .from('lessons')
    .select('status')
    .eq('id', lessonId)
    .single();
  if (error) logger.error('Failed to read the lesson status', { lessonId, code: error.code });
  return data?.status ?? undefined;
}
