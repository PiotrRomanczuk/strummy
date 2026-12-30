'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { runAction, type ActionCaller } from '@/lib/auth/action-auth';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { endTeacherStudentLink } from '@/lib/services/teacher-students';
import {
  insertTeacherStudentLink,
  type AssignRefusal,
  type AssignStatus,
} from '@/lib/services/teacher-student-assign';

const log = createLogger('teacher-student-links');

const InputSchema = z.object({
  studentId: z.string().uuid(),
  /** Admin only: end another teacher's collaboration. Ignored for teachers. */
  teacherId: z.string().uuid().optional(),
});
type EndInput = z.infer<typeof InputSchema>;

/**
 * End a teacher↔student collaboration (sets `ended_at` on the active link).
 * A teacher ends their own; an admin may name the teacher. The student keeps
 * their account, lessons and history — they only leave the teacher's lists.
 * RLS (teacher_student_links_update) is the real boundary.
 */
export async function endCollaboration(input: unknown): Promise<{ error?: string }> {
  const parsed = InputSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid input' };
  const data = parsed.data;
  return runAction(
    { name: 'endCollaboration', roles: ['admin', 'teacher'], write: true },
    (caller) => endLink(caller, data)
  );
}

async function endLink(
  { profileId, isAdmin }: ActionCaller,
  { studentId, teacherId: named }: EndInput
): Promise<{ error?: string }> {
  const teacherId = isAdmin && named ? named : profileId;

  const supabase = await createClient();
  const result = await endTeacherStudentLink(supabase, teacherId, studentId);
  if (result.error) {
    log.error('Could not end collaboration', { error: result.error });
    return { error: 'Could not end the collaboration' };
  }
  if (result.ended === 0) return { error: 'No active collaboration with this student' };

  revalidatePath('/dashboard/users');
  revalidatePath(`/dashboard/users/${studentId}`);
  return {};
}

const AssignSchema = z.object({ studentId: z.string().uuid(), teacherId: z.string().uuid() });
type AssignInput = z.infer<typeof AssignSchema>;

const ASSIGN_ERRORS: Record<AssignRefusal, string> = {
  not_an_active_teacher: 'The chosen person is not an active teacher',
  not_a_student: 'This profile is not an active student',
  failed: 'Could not assign the student',
};

/**
 * Admin only: make `teacherId` teach `studentId` (OpenProject #4087, #4091).
 * Starts a new collaboration or resumes an ended one; a repeat is harmless
 * (`already_active`). Runs on the admin's own client: the links insert policy
 * admits admins only, so the database refuses anyone else as well.
 */
export async function assignStudentToTeacher(
  input: unknown
): Promise<{ status: AssignStatus } | { error: string }> {
  const parsed = AssignSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid input' };
  const data = parsed.data;
  return runAction({ name: 'assignStudentToTeacher', roles: ['admin'], write: true }, () =>
    assignLink(data)
  );
}

async function assignLink({ studentId, teacherId }: AssignInput) {
  const supabase = await createClient();
  const outcome = await insertTeacherStudentLink(supabase, teacherId, studentId);
  if ('refusal' in outcome) {
    if (outcome.refusal === 'failed') log.error('Could not assign the student');
    return { error: ASSIGN_ERRORS[outcome.refusal] };
  }
  revalidatePath('/dashboard/users');
  revalidatePath(`/dashboard/users/${studentId}`);
  return { status: outcome.status };
}
