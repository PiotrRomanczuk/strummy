import { createAdminClient } from '@/lib/supabase/admin';
import { CalcomTeacherProfileIdSchema } from '@/schemas/CalcomWebhookSchema';

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * The teacher every Cal.com booking is assigned to, named explicitly by
 * `CALCOM_TEACHER_PROFILE_ID` (a profile id, not a secret; set per
 * environment on Vercel). Fails rather than guessing: before this, the lesson
 * went to whichever teacher/admin row the database returned first.
 */
export async function resolveCalcomTeacherId(admin: AdminClient): Promise<string> {
  const parsed = CalcomTeacherProfileIdSchema.safeParse(
    process.env.CALCOM_TEACHER_PROFILE_ID?.trim()
  );
  if (!parsed.success) {
    throw new Error('Cal.com webhook: CALCOM_TEACHER_PROFILE_ID is not set to a profile id');
  }

  // Roles live on profiles (is_teacher / is_admin). user_roles is a retired table nothing writes any more, so a
  // lookup there refused every booking once the old rows were gone (OpenProject 1454).
  const { data, error } = await admin
    .from('profiles')
    .select('id')
    .eq('id', parsed.data)
    .or('is_teacher.eq.true,is_admin.eq.true')
    .is('deleted_at', null)
    .maybeSingle();

  if (error || !data) {
    throw new Error('Cal.com webhook: CALCOM_TEACHER_PROFILE_ID is not a teacher or admin');
  }
  return parsed.data;
}
