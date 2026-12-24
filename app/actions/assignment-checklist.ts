'use server';

import { revalidatePath } from 'next/cache';

import { createClient } from '@/lib/supabase/server';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { ChecklistSchema } from '@/schemas/AssignmentSchema';
import { createLogger } from '@/lib/logger';
import { ChecklistToggleSchema } from '@/schemas/ChecklistToggleSchema';

const log = createLogger('assignment-checklist-action');

type ChecklistResult = { success: true } | { error: string };

/**
 * Tick/untick a single checklist item.
 *
 * Both sides write through a database function that locks the row and flips the
 * one item's `done` flag, so a student and a teacher ticking at the same moment
 * keep both ticks. A student's is the SECURITY DEFINER RPC
 * `student_toggle_checklist_item`, which re-validates ownership in SQL — the DB
 * is the boundary (ADR-0001), not this code. A teacher's or admin's is
 * `toggle_checklist_item`, which runs with their own rights under RLS. Either
 * way only `done` changes; text/order/membership are never mutated here.
 */
export async function toggleChecklistItemAction(
  assignmentId: string,
  itemId: string,
  done: boolean
): Promise<ChecklistResult> {
  const { user, profileId, isAdmin, isTeacher, isStudent, isDevelopment } =
    await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };
  if (!user || !profileId) return { error: 'Unauthorized' };
  if (!ChecklistToggleSchema.safeParse({ assignmentId, itemId, done }).success) {
    return { error: 'Invalid checklist tick' };
  }

  const supabase = await createClient();
  const { data: assignment, error: fetchError } = await supabase
    .from('assignments')
    .select('id, teacher_id, student_id, checklist')
    .eq('id', assignmentId)
    .is('deleted_at', null)
    .single();

  if (fetchError || !assignment) return { error: 'Assignment not found' };

  // Profile ids, not the auth id: they differ for a student who claimed a shadow profile.
  const isOwningStudent = isStudent && assignment.student_id === profileId;
  const isOwningTeacher = isTeacher && assignment.teacher_id === profileId;
  if (!isAdmin && !isOwningTeacher && !isOwningStudent) {
    return { error: 'You cannot change this assignment' };
  }

  const parsed = ChecklistSchema.safeParse(assignment.checklist);
  const items = parsed.success ? parsed.data : [];
  if (!items.some((i) => i.id === itemId)) return { error: 'Checklist item not found' };

  const useStudentRpc = isOwningStudent && !isAdmin && !isOwningTeacher;
  const { error: updateError } = await supabase.rpc(
    useStudentRpc ? 'student_toggle_checklist_item' : 'toggle_checklist_item',
    { p_assignment_id: assignmentId, p_item_id: itemId, p_done: done }
  );

  if (updateError) {
    log.error('Failed to toggle checklist item', { assignmentId, itemId, error: updateError });
    return { error: 'Failed to update checklist' };
  }

  revalidatePath('/dashboard/assignments');
  revalidatePath(`/dashboard/assignments/${assignmentId}`);
  return { success: true };
}
