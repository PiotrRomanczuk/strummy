import 'server-only';
import {
  confirmAccountEmail,
  createAccount,
  createSignInLink,
  findAccountIdByEmail,
} from '@/lib/auth/accounts';
import type { createAdminClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';

// Sign-in account helpers for a student, moved out of `app/dashboard/actions.ts`
// (a `'use server'` file, where every export is a callable endpoint). The
// caller must have checked role and scope.
//
// No caller since `createShadowUser` switched to `createShadowProfileFor`: kept
// for review, not deleted (they create an auth account and rewrite, move and
// delete existing profiles).

type AdminClient = ReturnType<typeof createAdminClient>;

/** The auth user id for `studentEmail`: an existing account, or a new confirmed one. */
export async function findOrCreateAuthUser(studentEmail: string): Promise<string> {
  const existingId = await findAccountIdByEmail(studentEmail);
  if (existingId) return existingId;

  // A sign-in link makes the account too; creating it outright is the fallback.
  const metadata = { is_student: true };
  const link = await createSignInLink(studentEmail, metadata);
  if (link.error) {
    const created = await createAccount(studentEmail, metadata);
    if (created.error) throw new Error(`Failed to create/find user: ${created.error.message}`);
    if (created.accountId) return created.accountId;
  } else if (link.accountId) {
    if (!link.emailVerified) await confirmAccountEmail(link.accountId);
    return link.accountId;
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
