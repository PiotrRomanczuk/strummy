import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { guardTestAccountMutation } from '@/lib/auth/test-account-guard';
import type { createAdminClient } from '@/lib/supabase/admin';

/**
 * The billing tables have no write policy for signed-in users, so every write
 * goes through the service role. That makes this check the whole access
 * control: it returns the caller's own profile id, and every billing write is
 * pinned to it — a teacher only ever touches their own price list and sales.
 *
 * A plain module, not a server action: exported from a `'use server'` file it
 * would become an endpoint anyone could call.
 */
export async function requireBillingTeacher(): Promise<
  { teacherId: string; isAdmin: boolean } | { error: string }
> {
  const { user, profileId, isAdmin, isTeacher, isDevelopment } = await getUserWithRolesSSR();
  const guard = guardTestAccountMutation(isDevelopment);
  if (guard) return { error: guard.error };
  if (!user || !profileId) return { error: 'Unauthorized' };
  if (!isAdmin && !isTeacher) return { error: 'Only teachers and admins can manage billing' };
  return { teacherId: profileId, isAdmin };
}

/**
 * Whether the teacher has (had) a lesson with the student — the relation the
 * `lesson_packages_select` policy uses. Billing writes bypass RLS, so a
 * non-admin teacher is held to it explicitly.
 */
export async function teachesStudent(
  admin: ReturnType<typeof createAdminClient>,
  teacherId: string,
  studentId: string
): Promise<boolean> {
  const { data } = await admin
    .from('lessons')
    .select('id')
    .eq('teacher_id', teacherId)
    .eq('student_id', studentId)
    .is('deleted_at', null)
    .limit(1)
    .maybeSingle();
  return Boolean(data);
}
