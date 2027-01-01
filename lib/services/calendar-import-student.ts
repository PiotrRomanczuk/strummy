import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createLogger } from '@/lib/logger';
import { mayTeachStudentAs } from '@/lib/access/teacher-student-check';
import { linkNewShadowOrRollBack } from '@/lib/services/shadow-profile';
import {
  resolveLessonStudent,
  type CalendarAttendee,
  type LessonStudent,
} from '@/lib/services/calendar-attendee';

/**
 * The student a calendar import may write a lesson for (OpenProject #4092).
 *
 * Every import path (bulk import, Google webhook, daily cron) writes with the
 * service role, so the lessons insert policy never runs and the lesson trigger
 * would start a collaboration for any pair. The rule is asked here instead, as
 * `POST /api/lessons` asks it: an admin may import for any student; a teacher
 * only for a student they have an active link with, or for a new shadow
 * profile this same import has just created (linked to the teacher first). A
 * student without an active link is assigned to a teacher by an admin.
 */

type Admin = SupabaseClient<Database>;

const log = createLogger('calendar-import');

/** Whose calendar is imported: `profileId` is profiles.id, `email` keeps them out of the attendees. */
export type ImportTeacher = { profileId: string; email: string; isAdmin: boolean };

/** A teacher's new student is linked first; an admin's lesson starts the link itself. */
async function linkNewStudent(
  admin: Admin,
  teacher: ImportTeacher,
  studentId: string
): Promise<LessonStudent> {
  if (teacher.isAdmin) return { ok: true, studentId, via: 'created' };
  if (await linkNewShadowOrRollBack(admin, teacher.profileId, studentId)) {
    return { ok: true, studentId, via: 'created' };
  }
  return { ok: false, reason: 'lookup_failed', error: 'Could not link the new student' };
}

/**
 * Resolve the event's student and keep it only when the teacher may teach them.
 * `manualStudentId` (a hand-picked student) passes the same check.
 */
export async function resolveImportStudent(
  admin: Admin,
  teacher: ImportTeacher,
  attendees: CalendarAttendee[] | null | undefined,
  manualStudentId?: string
): Promise<LessonStudent> {
  const match: LessonStudent = manualStudentId
    ? { ok: true, studentId: manualStudentId, via: 'student' }
    : await resolveLessonStudent(attendees, teacher.email, admin);
  if (!match.ok) return match;
  if (match.via === 'created') return linkNewStudent(admin, teacher, match.studentId);

  const actor = { profileId: teacher.profileId, isAdmin: teacher.isAdmin };
  if (await mayTeachStudentAs(admin, actor, match.studentId)) return match;
  log.info('Calendar event skipped: the student is not taught by this teacher', {
    teacherId: teacher.profileId,
    studentId: match.studentId,
  });
  return { ok: false, reason: 'not_your_student' };
}
