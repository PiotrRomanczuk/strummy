'use server';

import { createClient } from '@/lib/supabase/server';
import { authorizeAction, ACTION_UNAUTHORIZED } from '@/lib/auth/action-auth';
import {
  getPendingConflicts,
  resolveConflictManually,
  autoResolveOldConflicts,
} from '@/lib/services/sync-conflict-resolver';
import { isConflictOwnedBy } from '@/lib/services/sync-conflict-queries';
import { UUIDPattern } from '@/schemas/CommonSchema';
import { logger } from '@/lib/logger';

interface ConflictData {
  remote_title?: string;
  remote_scheduled_at?: string;
  remote_notes?: string;
  remote_updated?: string;
}

interface Conflict {
  id: string;
  lesson_id: string;
  conflict_data: ConflictData;
  created_at: string;
  lesson?: {
    title: string;
    scheduled_at: string;
    notes?: string | null;
    updated_at: string;
  };
}

/** Why the list could not be read; the page maps every code to its own text. */
export type ConflictsLoadCode = 'unauthorized' | 'forbidden' | 'load_failed';

const STAFF = { roles: ['teacher', 'admin'] } as const;

/**
 * Pending sync conflicts on the calling teacher's lessons (teacher or admin).
 */
export async function fetchPendingConflicts(): Promise<
  { success: true; conflicts: Conflict[] } | { success: false; code: ConflictsLoadCode }
> {
  const auth = await authorizeAction({ ...STAFF, name: 'fetchPendingConflicts' });
  if ('error' in auth) {
    return {
      success: false,
      code: auth.error === ACTION_UNAUTHORIZED ? 'unauthorized' : 'forbidden',
    };
  }
  try {
    const supabase = await createClient();
    // lessons.teacher_id is a PROFILE id. After an invite claim it differs from
    // the auth id, and the list came back empty for that teacher (#1079).
    const conflicts = await getPendingConflicts(supabase, auth.caller.profileId);
    return { success: true, conflicts: conflicts as Conflict[] };
  } catch (error) {
    logger.error('Error fetching conflicts:', error);
    return { success: false, code: 'load_failed' };
  }
}

/**
 * Resolve one sync conflict. Only the teacher of the conflict's lesson may.
 */
export async function resolveConflict(
  conflictId: string,
  resolution: 'use_local' | 'use_remote'
): Promise<{ success: boolean; error?: string }> {
  const auth = await authorizeAction({ name: 'resolveConflict', ...STAFF, write: true });
  if ('error' in auth) return { success: false, error: auth.error };
  if (!UUIDPattern.safeParse(conflictId).success) {
    return { success: false, error: 'Conflict not found' };
  }
  if (resolution !== 'use_local' && resolution !== 'use_remote') {
    return { success: false, error: 'Invalid resolution' };
  }
  try {
    const supabase = await createClient();
    // Explicit owner check before any write, in addition to RLS.
    if (!(await isConflictOwnedBy(supabase, conflictId, auth.caller.profileId))) {
      return { success: false, error: 'Conflict not found' };
    }
    const result = await resolveConflictManually(supabase, conflictId, resolution);
    return result.success ? result : { success: false, error: 'Failed to resolve conflict' };
  } catch (error) {
    logger.error('Error resolving conflict:', error);
    return { success: false, error: 'Failed to resolve conflict' };
  }
}

/**
 * Auto-resolve the caller's old conflicts (older than 7 days).
 */
export async function autoResolveOldConflictsAction(): Promise<{
  success: boolean;
  resolved?: number;
  failed?: number;
  error?: string;
}> {
  const auth = await authorizeAction({
    name: 'autoResolveOldConflictsAction',
    ...STAFF,
    write: true,
  });
  if ('error' in auth) return { success: false, error: auth.error };
  try {
    const supabase = await createClient();
    const result = await autoResolveOldConflicts(supabase);
    return { success: true, resolved: result.resolved, failed: result.failed };
  } catch (error) {
    logger.error('Error auto-resolving conflicts:', error);
    return { success: false, error: 'Failed to auto-resolve conflicts' };
  }
}
