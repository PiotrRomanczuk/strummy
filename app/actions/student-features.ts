'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { canActOnStudent } from '@/lib/access/teacher-student-check';
import { ACTION_FORBIDDEN, runAction, type ActionCaller } from '@/lib/auth/action-auth';
import { STUDENT_FEATURES } from '@/lib/config/student-features';
import { createLogger } from '@/lib/logger';
import { createClient } from '@/lib/supabase/server';

const log = createLogger('student-features');

const InputSchema = z.object({
  studentId: z.string().uuid(),
  feature: z.enum(STUDENT_FEATURES),
  isEnabled: z.boolean(),
});
type FeatureInput = z.infer<typeof InputSchema>;

/**
 * Turn one feature on or off for a student. Staff only, and only for a student
 * the caller may manage (checked first, so a refused caller gets an error
 * instead of a delete that matches no rows); the caller's own client writes,
 * so `student_feature_access` RLS says the same again.
 */
export async function setStudentFeature(input: unknown): Promise<{ error?: string }> {
  const parsed = InputSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid input' };
  const data = parsed.data;
  return runAction(
    { name: 'setStudentFeature', roles: ['admin', 'teacher'], write: true },
    (caller) => saveFeature(caller, data)
  );
}

async function saveFeature(
  { profileId, isAdmin }: ActionCaller,
  { studentId, feature, isEnabled }: FeatureInput
): Promise<{ error?: string }> {
  const supabase = await createClient();
  if (!(await canActOnStudent(supabase, { profileId, isAdmin }, studentId))) {
    return { error: ACTION_FORBIDDEN };
  }
  const table = supabase.from('student_feature_access');
  const { error } = isEnabled
    ? await table.upsert(
        { student_id: studentId, feature_key: feature, enabled_by: profileId },
        { onConflict: 'student_id,feature_key', ignoreDuplicates: true }
      )
    : await table.delete().eq('student_id', studentId).eq('feature_key', feature);

  if (error) {
    log.error('Could not change student feature', { code: error.code, feature });
    return { error: 'Could not save' };
  }

  revalidatePath(`/dashboard/users/${studentId}`);
  return {};
}
