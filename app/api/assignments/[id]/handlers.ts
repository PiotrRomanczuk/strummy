import { SupabaseClient } from '@supabase/supabase-js';
import { canActOnStudent } from '@/lib/access/teacher-student-check';
import { logger } from '@/lib/logger';
import { ASSIGNMENT_DETAIL_SELECT, type AssignmentCallerRoles } from './assignment-detail';

/**
 * Check if user has access to view an assignment
 */
function checkViewAccess(
  profile: AssignmentCallerRoles,
  assignment: { teacher_id: string; student_id: string },
  userId: string
): boolean {
  return (
    profile.isAdmin ||
    (profile.isTeacher && assignment.teacher_id === userId) ||
    (profile.isStudent && assignment.student_id === userId)
  );
}

/**
 * Check if user has permission to delete an assignment
 */
function checkDeletePermission(
  profile: AssignmentCallerRoles,
  assignment: { teacher_id: string },
  userId: string
): boolean {
  return profile.isAdmin || (profile.isTeacher && assignment.teacher_id === userId);
}

/**
 * GET handler - Fetch single assignment
 */
export async function getAssignmentHandler(
  supabase: SupabaseClient,
  assignmentId: string,
  userId: string,
  profile: AssignmentCallerRoles
) {
  // Fetch assignment with related data (exclude soft-deleted)
  const { data: assignment, error } = await supabase
    .from('assignments')
    .select(ASSIGNMENT_DETAIL_SELECT)
    .eq('id', assignmentId)
    .is('deleted_at', null)
    .single();

  if (error || !assignment) {
    return { data: null, error: 'Assignment not found', status: 404 };
  }

  // Check access permissions
  if (!checkViewAccess(profile, assignment, userId)) {
    return { data: null, error: 'Access denied', status: 403 };
  }

  return { data: assignment, error: null, status: 200 };
}

/**
 * DELETE handler - Delete assignment
 */
export async function deleteAssignmentHandler(
  supabase: SupabaseClient,
  assignmentId: string,
  userId: string,
  profile: AssignmentCallerRoles
) {
  // Fetch existing assignment to check ownership (exclude soft-deleted)
  const { data: existingAssignment, error: fetchError } = await supabase
    .from('assignments')
    .select('teacher_id, student_id')
    .eq('id', assignmentId)
    .is('deleted_at', null)
    .single();

  if (fetchError || !existingAssignment) {
    return { data: null, error: 'Assignment not found', status: 404 };
  }

  // Check delete permissions
  if (!checkDeletePermission(profile, existingAssignment, userId)) {
    return {
      data: null,
      error: 'Only admins and the assignment creator can delete assignments',
      status: 403,
    };
  }

  // The update policy asks the same; the service client (API key) does not run it.
  const actor = { profileId: userId, isAdmin: profile.isAdmin };
  if (!(await canActOnStudent(supabase, actor, existingAssignment.student_id))) {
    return {
      data: null,
      error: 'You can only delete assignments of your own students',
      status: 403,
    };
  }

  // Soft delete assignment
  const { error } = await supabase
    .from('assignments')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', assignmentId);

  if (error) {
    logger.error('Error deleting assignment:', error);
    return { data: null, error: 'Failed to delete assignment', status: 500 };
  }

  return { data: { message: 'Assignment deleted successfully' }, error: null, status: 200 };
}
