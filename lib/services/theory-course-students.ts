import 'server-only';

import { getTeacherStudentIds } from '@/lib/access/teacher-student-check';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

const log = createLogger('theory-course-students');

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

/**
 * Who was given each of the courses, by course id, as far as the caller may see
 * it. One query for all of them; null when it fails, so nobody reads a zero.
 */
export async function getCourseReaders(courseIds: string[]): Promise<Map<string, string[]> | null> {
  if (courseIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('theoretical_courses')
    .select('id, theoretical_course_access(profile_id)')
    .in('id', courseIds);
  if (error) {
    log.error('course readers failed', { code: error.code });
    return null;
  }
  return new Map(data.map((c) => [c.id, c.theoretical_course_access.map((a) => a.profile_id)]));
}

/**
 * Whether a course the caller cannot read is there at all: a published one was
 * simply not given to them. False when that cannot be checked.
 */
export async function isPublishedCourse(courseId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('theory_course_is_published', {
    p_course_id: courseId,
  });
  // 22P02: the address holds no id, so there is no such course.
  if (error && error.code !== '22P02') log.error('course check failed', { code: error.code });
  return data === true;
}
