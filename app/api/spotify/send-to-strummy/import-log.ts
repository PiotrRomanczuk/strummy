import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import type { TablesInsert } from '@/types/database.types';

const log = createLogger('shortcut-import-log');

export type ShortcutImportEntry = Omit<TablesInsert<'apple_shortcut_song_import_log'>, 'id'>;

/**
 * One row per import attempt, read by /dashboard/admin/import-logs. `user_id`
 * is the account id (`auth.users.id`), which the table's policies compare with.
 * Best effort: a row that cannot be written never changes the import's answer.
 * The service role writes it, so the caller's role is checked first (the route).
 */
export async function logShortcutImport(entry: ShortcutImportEntry): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from('apple_shortcut_song_import_log')
      .insert(entry);
    if (error) log.error('Could not write the import log', { code: error.code });
  } catch (error) {
    log.error('Could not write the import log', { error: String(error) });
  }
}
