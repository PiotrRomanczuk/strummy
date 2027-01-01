import 'server-only';
import type { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

// Sign-in account helpers for a student, moved out of `app/dashboard/actions.ts`
// (a `'use server'` file, where every export is a callable endpoint). They take
// the admin client from the caller, which must have checked role and scope.
//
// No caller since `createShadowUser` switched to `createShadowProfileFor`: kept
// for review, not deleted (they create an auth account and rewrite, move and
// delete existing profiles).

type AdminClient = ReturnType<typeof createAdminClient>;

/** The auth user id for `studentEmail`: an existing account, or a new confirmed one. */
export async function findOrCreateAuthUser(
  supabaseAdmin: AdminClient,
  studentEmail: string
): Promise<string> {
  // 1. Search existing auth users
  let page = 1;
  while (page <= 5) {
    const {
      data: { users },
      error,
    } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 100 });

    if (error || !users || users.length === 0) break;

    const found = users.find((u) => u.email?.toLowerCase() === studentEmail.toLowerCase());
    if (found) return found.id;
    page++;
  }

  // 2. Try generateLink, then createUser as fallback
  const { data: linkData, error: linkError } = await supabaseAdmin.auth.admin.generateLink({
    type: 'magiclink',
    email: studentEmail,
    options: {
      data: { is_student: true },
    },
  });

  if (linkError) {
    const { data: newUser, error: createError } = await supabaseAdmin.auth.admin.createUser({
      email: studentEmail,
      email_confirm: true,
      user_metadata: { is_student: true },
    });

    if (createError) throw new Error(`Failed to create/find user: ${createError.message}`);
    return newUser.user.id;
  }

  if (linkData?.user) {
    if (!linkData.user.email_confirmed_at) {
      await supabaseAdmin.auth.admin.updateUserById(linkData.user.id, { email_confirm: true });
    }
    return linkData.user.id;
  }

  throw new Error('Could not obtain user ID for shadow user');
}

const studentProfileRow = (userId: string, studentEmail: string) => ({
  id: userId,
  email: studentEmail,
  full_name: null,
  is_student: true,
  is_teacher: false,
  is_admin: false,
  is_development: false,
  updated_at: new Date().toISOString(),
});

/** Upserts a student profile with id `userId`; a duplicate email goes to the orphan cleanup. */
export async function upsertStudentProfile(
  supabaseAdmin: AdminClient,
  userId: string,
  studentEmail: string
): Promise<void> {
  const { error } = await supabaseAdmin
    .from('profiles')
    .upsert(studentProfileRow(userId, studentEmail), { onConflict: 'id' });

  if (!error) return;

  // Handle duplicate email (orphan profile)
  if (error.code === '23505' && error.message?.includes('email')) {
    await cleanupOrphanProfiles(supabaseAdmin, userId, studentEmail);
    return;
  }

  logger.error('Failed to upsert shadow profile:', error);
  throw new Error('Failed to ensure shadow profile exists');
}

async function cleanupOrphanProfiles(
  supabaseAdmin: AdminClient,
  userId: string,
  studentEmail: string
): Promise<void> {
  const { data: orphan } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('email', studentEmail)
    .single();

  if (!orphan || orphan.id === userId) return;

  // Rename orphan email to free constraint
  const tempEmail = `${studentEmail}_migrated_${Date.now()}`;
  await supabaseAdmin.from('profiles').update({ email: tempEmail }).eq('id', orphan.id);

  // Create new profile
  const { error } = await supabaseAdmin
    .from('profiles')
    .upsert(studentProfileRow(userId, studentEmail), { onConflict: 'id' });

  if (error) throw new Error(`Failed to create profile after cleanup: ${error.message}`);

  // Migrate related data
  await supabaseAdmin.from('lessons').update({ student_id: userId }).eq('student_id', orphan.id);
  await supabaseAdmin.from('lessons').update({ teacher_id: userId }).eq('teacher_id', orphan.id);
  await supabaseAdmin
    .from('assignments')
    .update({ student_id: userId })
    .eq('student_id', orphan.id);
  await supabaseAdmin
    .from('assignments')
    .update({ teacher_id: userId })
    .eq('teacher_id', orphan.id);

  // Delete orphan
  await supabaseAdmin.from('profiles').delete().eq('id', orphan.id);
}
