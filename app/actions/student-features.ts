'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';

import { runAction } from '@/lib/auth/action-auth';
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
 * Turn one feature on or off for a student. Staff only; the caller's own
 * client writes, so `student_feature_access` RLS limits a teacher to the
 * students they teach.
 */
export async function setStudentFeature(input: unknown): Promise<{ error?: string }> {
  const parsed = InputSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid input' };
  const data = parsed.data;
  return runAction({ roles: ['admin', 'teacher'], write: true }, ({ profileId }) =>
    saveFeature(profileId, data)
  );
}

async function saveFeature(
  profileId: string,
  { studentId, feature, isEnabled }: FeatureInput
): Promise<{ error?: string }> {
  const supabase = await createClient();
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
