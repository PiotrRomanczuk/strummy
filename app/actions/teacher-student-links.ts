'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';
import { endTeacherStudentLink } from '@/lib/services/teacher-students';

const log = createLogger('teacher-student-links');

const InputSchema = z.object({
  studentId: z.string().uuid(),
  /** Admin only: end another teacher's collaboration. Ignored for teachers. */
  teacherId: z.string().uuid().optional(),
});

/**
 * End a teacher↔student collaboration (sets `ended_at` on the active link).
 * A teacher ends their own; an admin may name the teacher. The student keeps
 * their account, lessons and history — they only leave the teacher's lists.
 * RLS (teacher_student_links_update) is the real boundary.
 */
export async function endCollaboration(input: unknown): Promise<{ error?: string }> {
  const parsed = InputSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid input' };

  const { user, profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  if (!user) return { error: 'Unauthorized' };
  if (!isAdmin && !isTeacher) return { error: 'Forbidden' };

  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };

  const { studentId } = parsed.data;
  const teacherId = isAdmin && parsed.data.teacherId ? parsed.data.teacherId : profileId;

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
