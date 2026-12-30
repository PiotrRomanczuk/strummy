import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { canEditLesson, loadLessonParties, type LessonViewer } from '@/lib/access/lesson-access';
import { canActOnStudent } from '@/lib/access/teacher-student-check';
import { createLogger } from '@/lib/logger';

const log = createLogger('drive-file-entity-access');

type Client = SupabaseClient<Database>;

/**
 * Whether the caller may attach a file to a lesson or an assignment: an admin
 * anywhere, a teacher only where the student is theirs (the lesson is theirs,
 * or they teach the student of the lesson / assignment / profile). A song is
 * shared: any teacher adds. The database says the same (may_attach_drive_file), and
 * uses it for reading too.
 * Fails closed: an entity that cannot be read, or whose lookup errors, is a no.
 */
export async function mayAttachToEntity(
  client: Client,
  viewer: LessonViewer & { profileId: string },
  entityType: string,
  entityId: string
): Promise<boolean> {
  if (viewer.isAdmin) return true;
  const actor = { profileId: viewer.profileId, isAdmin: false };
  if (entityType === 'lesson') {
    const parties = await loadLessonParties(client, entityId);
    if (!parties) return false;
    return canEditLesson(viewer, parties) || canActOnStudent(client, actor, parties.studentId);
  }
  if (entityType === 'assignment') {
    const { data, error } = await client
      .from('assignments')
      .select('student_id')
      .eq('id', entityId)
      .is('deleted_at', null)
      .maybeSingle();
    if (error) log.error('assignment owner lookup failed', { code: error.code });
    if (error || !data?.student_id) return false;
    return canActOnStudent(client, actor, data.student_id);
  }
  // A file on a profile is shown to that student: only their teacher puts it there.
  if (entityType === 'profile') return canActOnStudent(client, actor, entityId);
  return entityType === 'song';
}
