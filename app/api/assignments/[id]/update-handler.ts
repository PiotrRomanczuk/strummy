import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { canActOnStudent } from '@/lib/access/teacher-student-check';
import { createLogger } from '@/lib/logger';
import { notifyTeacherOfCompletion } from '@/lib/services/assignment-completion-notifier';
import { validateStatusTransition, type AssignmentUpdate } from '@/schemas/AssignmentSchema';
import { lessonLinkRefusal } from '../lesson-link';
import { ASSIGNMENT_DETAIL_SELECT, type AssignmentCallerRoles } from './assignment-detail';

const log = createLogger('assignments-api-update');

type ExistingAssignment = {
  id: string;
  teacher_id: string;
  student_id: string;
  lesson_id: string | null;
  status: string;
  title: string | null;
};

/** Columns this endpoint changes; a homework never moves to another teacher or student. */
const EDITABLE = ['title', 'description', 'due_date', 'status', 'lesson_id', 'song_id'] as const;

/** Refusals of `student_update_assignment_status`, by SQLSTATE. */
const RPC_REFUSALS: Record<string, { error: string; status: number }> = {
  '23514': { error: 'Invalid status transition', status: 400 },
  '42501': { error: 'Access denied', status: 403 },
  P0002: { error: 'Assignment not found', status: 404 },
};

const refuse = (error: string, status: number) => ({ data: null, error, status });

/** Why the change does not fit the homework as it is stored, or null. */
async function changeRefusal(
  supabase: SupabaseClient,
  existing: ExistingAssignment,
  input: Partial<AssignmentUpdate>
): Promise<string | null> {
  if (input.status !== undefined) {
    const transition = validateStatusTransition(existing.status, input.status);
    if (!transition.valid) return transition.error ?? 'Invalid status transition';
  }
  // The link already stored may be sent back as it is, whatever became of the lesson.
  if (!input.lesson_id || input.lesson_id === existing.lesson_id) return null;
  const pair = { teacherId: existing.teacher_id, studentId: existing.student_id };
  return lessonLinkRefusal(supabase, input.lesson_id, pair);
}

/**
 * A student moves only the status, and only through the RPC (ASG-3): RLS has no
 * student update policy. The RPC reads the caller from the session, so a student
 * calling with an API key is refused (403).
 */
async function updateAsStudent(
  supabase: SupabaseClient,
  existing: ExistingAssignment,
  status: string
) {
  const { error } = await supabase.rpc('student_update_assignment_status', {
    p_assignment_id: existing.id,
    p_new_status: status,
  });
  if (error) {
    const refusal = RPC_REFUSALS[error.code];
    if (refusal) return refuse(refusal.error, refusal.status);
    log.error('Student status update failed', { assignmentId: existing.id, code: error.code });
    return refuse('Failed to update assignment', 500);
  }
  if (status === 'completed' && existing.status !== 'completed') {
    await notifyTeacherOfCompletion(existing);
  }

  const { data: assignment, error: readError } = await supabase
    .from('assignments')
    .select(ASSIGNMENT_DETAIL_SELECT)
    .eq('id', existing.id)
    .single();
  if (readError) {
    log.error('Reading the updated assignment failed', { code: readError.code });
    return refuse('Failed to load the updated assignment', 500);
  }
  return { data: assignment, error: null, status: 200 };
}

async function updateAsStaff(
  supabase: SupabaseClient,
  existing: ExistingAssignment,
  changes: Record<string, unknown>
) {
  const update = supabase.from('assignments').update(changes);
  let query = update.eq('id', existing.id).is('deleted_at', null);
  // Repeats the status just read, so a hand-in that lands in between wins.
  if (changes.status !== undefined) query = query.eq('status', existing.status);
  const { data: assignment, error } = await query.select(ASSIGNMENT_DETAIL_SELECT).maybeSingle();

  if (error) {
    log.error('Updating the assignment failed', { assignmentId: existing.id, code: error.code });
    return refuse('Failed to update assignment', 500);
  }
  if (!assignment) return refuse('The assignment changed in the meantime', 409);
  return { data: assignment, error: null, status: 200 };
}

/**
 * PATCH /api/assignments/[id]. `supabase` may be the service client (an API key
 * has no session), so role, row and student are checked here as the update
 * policy checks them.
 */
export async function updateAssignmentHandler(
  supabase: SupabaseClient,
  assignmentId: string,
  userId: string,
  profile: AssignmentCallerRoles,
  input: Partial<AssignmentUpdate>,
  body: Record<string, unknown>
) {
  const { data, error } = await supabase
    .from('assignments')
    .select('id, teacher_id, student_id, lesson_id, status, title')
    .eq('id', assignmentId)
    .is('deleted_at', null)
    .single();
  if (error || !data) return refuse('Assignment not found', 404);
  const existing: ExistingAssignment = data;
  const isStaff = profile.isAdmin || (profile.isTeacher && existing.teacher_id === userId);
  if (!isStaff && !(profile.isStudent && existing.student_id === userId)) {
    return refuse('Access denied', 403);
  }
  if (!isStaff && Object.keys(body).some((field) => field !== 'status')) {
    return refuse('Students can only update assignment status', 403);
  }

  const changes = Object.fromEntries(
    EDITABLE.filter((field) => input[field] !== undefined).map((field) => [field, input[field]])
  );
  if (Object.keys(changes).length === 0) return refuse('Nothing to update', 400);

  const actor = { profileId: userId, isAdmin: profile.isAdmin };
  if (isStaff && !(await canActOnStudent(supabase, actor, existing.student_id))) {
    return refuse('You can only change assignments of your own students', 403);
  }
  const refusal = await changeRefusal(supabase, existing, input);
  if (refusal) return refuse(refusal, 400);

  return isStaff
    ? updateAsStaff(supabase, existing, changes)
    : updateAsStudent(supabase, existing, input.status as string);
}
