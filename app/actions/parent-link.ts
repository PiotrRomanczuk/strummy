'use server';

import { revalidatePath } from 'next/cache';

import { sendUserInvite } from '@/app/dashboard/actions';
import { ACTION_FORBIDDEN, runAction, type ActionCaller } from '@/lib/auth/action-auth';
import { createLogger } from '@/lib/logger';
import { createAdminClient } from '@/lib/supabase/admin';
import { canActOnStudent } from '@/lib/access/teacher-student-check';
import { isActiveProfile } from '@/lib/auth/loadAuthedProfile';
import {
  ParentInviteSchema,
  StudentIdSchema,
  type ParentInviteInput,
} from '@/schemas/ParentLinkSchema';

const log = createLogger('parent-link');

export type ParentLinkResult =
  { ok: true; invited: boolean; inviteError?: string } | { error: string };

type AdminClient = ReturnType<typeof createAdminClient>;

const READ_FAILED = 'Could not read the student or parent';
const LINK_FAILED = 'Could not link the parent';
const CREATE_FAILED = 'Could not create the parent profile';
/** The parent card translates it (`useParentLink`). */
const DEACTIVATED = { error: 'This account is deactivated. Activate it first.' };

/** Log a failed query by its code (never its text) and answer with fixed text. */
function failed(what: string, error: { code?: string }, message: string): { error: string } {
  log.error(what, { code: error.code });
  return { error: message };
}

/** Staff only, and never a demo account: every action here writes. */
const staff = (name: string) => ({ name, roles: ['admin', 'teacher'], write: true }) as const;
/** The card shows this text; the gate's generic "Forbidden" would say less. */
const refused = (error: string): ParentLinkResult => ({
  error: error === ACTION_FORBIDDEN ? 'Only teachers and admins can link parents' : error,
});

/**
 * Every action below first asks `canActOnStudent`: admins, or the teacher who
 * teaches this student. Profiles are written with the service role —
 * `profiles_update_own` lets a teacher change no one else's row — so the gate's
 * role check plus that one are the whole access control. "Teaches" is the
 * database's own answer (`teacher_teaches_student`), never a role alone: a
 * parent linked here sees the child's lessons and assignments.
 */
const NOT_YOURS = { error: 'You can only manage parents of your own students' };

/**
 * The profile that will be the parent: an existing parent with this address,
 * or a new placeholder (shadow) profile the invite will claim. An address that
 * already belongs to a student or a member of staff is refused — linking it
 * would make that person a parent by mistake. So is one of a deactivated person:
 * an admin activates them first (owner decision, 2026-12-24).
 */
async function resolveParentProfile(
  admin: AdminClient,
  fullName: string,
  email: string
): Promise<{ id: string } | { error: string }> {
  for (const column of ['email', 'invite_email'] as const) {
    const { data, error } = await admin
      .from('profiles')
      .select('id, is_parent, is_student, is_teacher, is_admin, is_active, deleted_at')
      .eq(column, email)
      .limit(1)
      .maybeSingle();
    if (error) return failed('Failed to look up the parent profile', error, READ_FAILED);
    if (!data) continue;
    if (data.is_student || data.is_teacher || data.is_admin) {
      return { error: 'This email belongs to a student or a teacher' };
    }
    if (!isActiveProfile(data)) return DEACTIVATED;
    if (!data.is_parent) {
      const { error: flagError } = await admin
        .from('profiles')
        .update({ is_parent: true })
        .eq('id', data.id);
      if (flagError) return failed('Failed to mark the parent', flagError, LINK_FAILED);
    }
    return { id: data.id };
  }

  const { data: created, error } = await admin
    .from('profiles')
    .insert({ full_name: fullName, invite_email: email, is_shadow: true, is_parent: true })
    .select('id')
    .single();
  if (!created) return failed('Failed to create the parent profile', error ?? {}, CREATE_FAILED);
  return { id: created.id };
}

/** Send (or re-send) the invite; a failure is reported, never thrown — the link already stands. */
async function invite(parentId: string): Promise<{ invited: boolean; inviteError?: string }> {
  try {
    await sendUserInvite(parentId);
    return { invited: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invite failed';
    // An account that already signed in needs no invite: linking was the whole job.
    if (message.includes('already signed in')) return { invited: false };
    log.warn('Parent invite failed', { message });
    return { invited: false, inviteError: message };
  }
}

/** Link a parent to a student by e-mail and send them the invite to Strummy. */
export async function inviteParent(input: ParentInviteInput): Promise<ParentLinkResult> {
  const parsed = ParentInviteSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid name or email' };
  const data = parsed.data;
  return runAction(staff('inviteParent'), (caller) => linkAndInvite(caller, data), refused);
}

async function linkAndInvite(
  caller: ActionCaller,
  { studentId, fullName, email }: ParentInviteInput
): Promise<ParentLinkResult> {
  const admin = createAdminClient();
  if (!(await canActOnStudent(admin, caller, studentId))) return NOT_YOURS;
  const { data: student, error: readError } = await admin
    .from('profiles')
    .select('id, email, invite_email')
    .eq('id', studentId)
    .eq('is_student', true)
    .maybeSingle();
  if (readError) return failed('Failed to read the student', readError, READ_FAILED);
  if (!student) return { error: 'Student not found' };
  if ([student.email, student.invite_email].some((own) => own?.toLowerCase() === email)) {
    return { error: "This is the student's own email" };
  }

  const parent = await resolveParentProfile(admin, fullName, email);
  if ('error' in parent) return parent;

  const { error: linkError } = await admin
    .from('profiles')
    .update({ parent_id: parent.id })
    .eq('id', studentId);
  if (linkError) return failed('Failed to link the parent', linkError, LINK_FAILED);

  const sent = await invite(parent.id);
  revalidatePath(`/dashboard/users/${studentId}`);
  return { ok: true, ...sent };
}

/** Send the linked parent's invite again (an expired or lost e-mail). */
export async function resendParentInvite(input: { studentId: string }): Promise<ParentLinkResult> {
  const parsed = StudentIdSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };
  const { studentId } = parsed.data;
  return runAction(
    staff('resendParentInvite'),
    (caller) => resendInvite(caller, studentId),
    refused
  );
}

async function resendInvite(caller: ActionCaller, studentId: string): Promise<ParentLinkResult> {
  const admin = createAdminClient();
  if (!(await canActOnStudent(admin, caller, studentId))) return NOT_YOURS;

  const { data: student, error } = await admin
    .from('profiles')
    .select('parent_id')
    .eq('id', studentId)
    .maybeSingle();
  if (error) return failed('Failed to read the linked parent', error, READ_FAILED);
  if (!student?.parent_id) return { error: 'No parent linked' };

  const sent = await invite(student.parent_id);
  return { ok: true, ...sent };
}

/** Remove the link. The parent's account stays; they just stop seeing this student. */
export async function unlinkParent(input: { studentId: string }): Promise<ParentLinkResult> {
  const parsed = StudentIdSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };
  const { studentId } = parsed.data;
  return runAction(staff('unlinkParent'), (caller) => unlink(caller, studentId), refused);
}

async function unlink(caller: ActionCaller, studentId: string): Promise<ParentLinkResult> {
  const admin = createAdminClient();
  if (!(await canActOnStudent(admin, caller, studentId))) return NOT_YOURS;

  const { error } = await admin.from('profiles').update({ parent_id: null }).eq('id', studentId);
  if (error) return failed('Failed to unlink the parent', error, 'Could not unlink the parent');
  revalidatePath(`/dashboard/users/${studentId}`);
  return { ok: true, invited: false };
}
