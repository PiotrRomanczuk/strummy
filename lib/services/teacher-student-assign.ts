import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { createLogger } from '@/lib/logger';

const log = createLogger('teacher-student-assign');

/**
 * An admin gives a student to a teacher, or resumes an ended collaboration
 * (OpenProject #4087, #4091). Since migration 20261223160000 a teacher cannot
 * start a collaboration with a student they have no active link with; this is
 * the admin's way to do it, without a lesson.
 *
 * Runs on the ADMIN'S OWN session client: `teacher_student_links_insert_admin`
 * lets an admin insert a link and `profiles_select_staff` lets an admin read
 * every profile, so no service-role client is needed. A non-admin session that
 * reached this code would be refused by the same policy.
 */
type Client = SupabaseClient<Database>;

export type StudentLink = {
  id: string;
  teacherId: string;
  teacherName: string;
  createdAt: string;
  endedAt: string | null;
};
export type AssignableTeacher = { id: string; name: string };
export type StudentCollaborations = {
  links: StudentLink[];
  teachers: AssignableTeacher[];
  /** A read failed: the lists may be incomplete, so the card must not say "no teacher". */
  loadFailed: boolean;
};

export type AssignRefusal = 'not_an_active_teacher' | 'not_a_student' | 'failed';
export type AssignStatus = 'assigned' | 'already_active';
export type AssignOutcome = { status: AssignStatus } | { refusal: AssignRefusal };

const UNIQUE_VIOLATION = '23505';
const TEACHER_LIST_LIMIT = 200;

const displayName = (row: { full_name: string | null; email: string | null } | null) =>
  row?.full_name?.trim() || row?.email || '—';

/** null = the lookup failed; false = not an active teacher. */
async function isActiveTeacher(db: Client, id: string): Promise<boolean | null> {
  const { data, error } = await db
    .from('profiles')
    .select('is_teacher, is_active, deleted_at')
    .eq('id', id)
    .maybeSingle();
  if (error) return null;
  return Boolean(data?.is_teacher && data.is_active && !data.deleted_at);
}

/** null = the lookup failed; false = not a student, or deleted / deletion requested. */
async function isAssignableStudent(db: Client, id: string): Promise<boolean | null> {
  const { data, error } = await db
    .from('profiles')
    .select('is_student, deleted_at, deletion_requested_at')
    .eq('id', id)
    .maybeSingle();
  if (error) return null;
  return Boolean(data?.is_student && !data.deleted_at && !data.deletion_requested_at);
}

/**
 * Start an active link. Idempotent: an active link already there (the partial
 * unique index `teacher_student_links_active_uidx`) answers `already_active`.
 * An ended link stays as history and a new active row resumes the
 * collaboration, as a lesson by an admin would.
 */
export async function insertTeacherStudentLink(
  db: Client,
  teacherId: string,
  studentId: string
): Promise<AssignOutcome> {
  if (teacherId === studentId) return { refusal: 'not_a_student' };
  const [teacher, student] = await Promise.all([
    isActiveTeacher(db, teacherId),
    isAssignableStudent(db, studentId),
  ]);
  if (teacher === null || student === null) return { refusal: 'failed' };
  if (!teacher) return { refusal: 'not_an_active_teacher' };
  if (!student) return { refusal: 'not_a_student' };

  const { error } = await db
    .from('teacher_student_links')
    .insert({ teacher_id: teacherId, student_id: studentId, source: 'manual' });
  if (!error) return { status: 'assigned' };
  if (error.code === UNIQUE_VIOLATION) return { status: 'already_active' };
  log.error('Could not insert the link', { error: error.message, code: error.code });
  return { refusal: 'failed' };
}

/** The student's collaborations, newest first, and the teachers an admin may pick. */
export async function getStudentCollaborations(
  db: Client,
  studentId: string
): Promise<StudentCollaborations> {
  const [links, teachers] = await Promise.all([
    db
      .from('teacher_student_links')
      .select(
        'id, teacher_id, created_at, ended_at, teacher:profiles!teacher_student_links_teacher_id_fkey(full_name, email)'
      )
      .eq('student_id', studentId)
      .order('created_at', { ascending: false }),
    db
      .from('profiles')
      .select('id, full_name, email')
      .eq('is_teacher', true)
      .eq('is_active', true)
      .is('deleted_at', null)
      .order('full_name')
      .limit(TEACHER_LIST_LIMIT),
  ]);
  // Fail visible: the reason in the log and `loadFailed` for the card.
  if (links.error) log.error('Could not read the student links', { error: links.error.message });
  if (teachers.error) log.error('Could not read the teachers', { error: teachers.error.message });
  return {
    loadFailed: Boolean(links.error || teachers.error),
    links: (links.data ?? []).map((row) => ({
      id: row.id,
      teacherId: row.teacher_id,
      teacherName: displayName(row.teacher),
      createdAt: row.created_at,
      endedAt: row.ended_at,
    })),
    teachers: (teachers.data ?? [])
      .filter((row) => row.id !== studentId)
      .map((row) => ({ id: row.id, name: displayName(row) })),
  };
}
