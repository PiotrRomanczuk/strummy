'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { runAction, type ActionCaller } from '@/lib/auth/action-auth';
import { assignmentDenialCode } from '@/lib/services/assignment-action-auth';
import type { AssignmentActionError } from '@/lib/services/assignment-action-errors';
import { validateStatusTransition, type AssignmentStatus } from '@/schemas/AssignmentSchema';
import { createLogger } from '@/lib/logger';
import { notifyTeacherOfCompletion } from '@/lib/services/assignment-completion-notifier';

const log = createLogger('assignment-status-action');

type StatusResult =
  { success: true; newStatus: AssignmentStatus } | { error: AssignmentActionError };

// Students may only advance their own work and never take a completion back;
// teachers/admin own the full machine.
const STUDENT_TARGETS: AssignmentStatus[] = ['in_progress', 'completed'];

/**
 * Status-only transition shared by students and teachers/admins.
 *
 * ASG-3: a student's write goes through `student_update_assignment_status`,
 * a SECURITY DEFINER RPC that re-validates ownership + the transition state
 * machine in SQL and writes only `status` — RLS has no student UPDATE policy
 * on `assignments` at all anymore, so this RPC is the only student write
 * path. The checks below stay for fast, specific error messages; the RPC is
 * the actual security boundary, not app code.
 *
 * Teachers/admins are unaffected — they still own the full state machine via
 * the existing teacher/admin UPDATE policy and go through a plain `.update()`.
 *
 * `shownStatus` is what the caller's page showed. Taking a completion back needs
 * it to be `completed`: "Start working" on a page opened before the student
 * handed the work in sends the same target and must not undo the hand-in.
 *
 * Any signed-in profile passes the gate; who may move THIS assignment is
 * decided below, from ownership.
 */
export async function updateAssignmentStatusAction(
  assignmentId: string,
  newStatus: AssignmentStatus,
  shownStatus?: AssignmentStatus
): Promise<StatusResult> {
  return runAction(
    { name: 'updateAssignmentStatusAction', write: true },
    (caller) => moveAssignment(caller, assignmentId, newStatus, shownStatus),
    (error): StatusResult => ({ error: assignmentDenialCode(error) })
  );
}

type WriteError = 'failed' | 'invalid_transition' | null;

function logRefusal(assignmentId: string, newStatus: AssignmentStatus, code: string): WriteError {
  log.error('Failed to update assignment status', { assignmentId, newStatus, code });
  return 'failed';
}

async function writeAsStudent(id: string, newStatus: AssignmentStatus): Promise<WriteError> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('student_update_assignment_status', {
    p_assignment_id: id,
    p_new_status: newStatus,
  });
  return error ? logRefusal(id, newStatus, error.code) : null;
}

/** Repeats the status just read, so a hand-in that lands in between wins. */
async function writeAsManager(
  id: string,
  readStatus: AssignmentStatus,
  newStatus: AssignmentStatus
): Promise<WriteError> {
  const supabase = await createClient();
  const { data: moved, error } = await supabase
    .from('assignments')
    .update({ status: newStatus })
    .eq('id', id)
    .eq('status', readStatus)
    .select('id');
  if (error) return logRefusal(id, newStatus, error.code);
  return moved.length > 0 ? null : 'invalid_transition';
}

async function moveAssignment(
  { profileId, isAdmin, isTeacher, isStudent }: ActionCaller,
  assignmentId: string,
  newStatus: AssignmentStatus,
  shownStatus?: AssignmentStatus
): Promise<StatusResult> {
  const supabase = await createClient();
  const { data: assignment, error: fetchError } = await supabase
    .from('assignments')
    .select('id, teacher_id, student_id, status, title')
    .eq('id', assignmentId)
    .is('deleted_at', null)
    .single();

  if (fetchError || !assignment) return { error: 'not_found' };

  // student_id / teacher_id hold profile ids. A student who claimed a shadow
  // profile has profile id ≠ auth id, so comparing with user.id locked them out.
  const isOwningStudent = isStudent && assignment.student_id === profileId;
  const isOwningTeacher = isTeacher && assignment.teacher_id === profileId;
  if (!isAdmin && !isOwningTeacher && !isOwningStudent) {
    return { error: 'forbidden' };
  }
  const isStudentWrite = isOwningStudent && !isAdmin && !isOwningTeacher;
  const isReopen = assignment.status === 'completed' && newStatus !== 'completed';
  if (isReopen && (isStudentWrite || shownStatus !== 'completed')) {
    return { error: 'invalid_transition' };
  }
  if (isStudentWrite && !STUDENT_TARGETS.includes(newStatus)) {
    return { error: 'invalid_transition' };
  }

  const transition = validateStatusTransition(assignment.status, newStatus);
  if (!transition.valid) return { error: 'invalid_transition' };

  const writeError = isStudentWrite
    ? await writeAsStudent(assignmentId, newStatus)
    : await writeAsManager(assignmentId, assignment.status, newStatus);
  if (writeError) return { error: writeError };

  // The teacher learns about the student's completion in their inbox; a
  // teacher or admin closing it themselves has nothing to be told, and neither
  // has a teacher whose student completes it again from another device.
  const isNewlyCompleted = newStatus === 'completed' && assignment.status !== 'completed';
  if (isStudentWrite && isNewlyCompleted) await notifyTeacherOfCompletion(assignment);

  revalidatePath('/dashboard/assignments');
  revalidatePath(`/dashboard/assignments/${assignmentId}`);
  return { success: true, newStatus };
}
