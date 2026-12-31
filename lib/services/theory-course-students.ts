import 'server-only';

import { getTeacherStudentIds } from '@/lib/access/teacher-student-check';
import { createClient } from '@/lib/supabase/server';

/**
 * The students a teacher may give the starter course to: the ones they teach
 * now. The profiles policy also shows them students of finished lessons, whom
 * the database would refuse.
 */
export async function onlyTaughtBy<T extends { id: string }>(
  teacherId: string | null,
  students: T[]
): Promise<T[]> {
  if (!teacherId) return [];
  const taught = new Set(await getTeacherStudentIds(await createClient(), teacherId));
  return students.filter((student) => taught.has(student.id));
}
