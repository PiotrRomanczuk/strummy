'use server';

import { isDeactivatedInvitee } from '@/lib/auth/deactivated-invitee';
import { inviteMetadataFor } from '@/lib/auth/invite-metadata';
import { appBaseUrl } from '@/lib/config/app-base-url';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logInviteSent, logInviteFailed, logShadowUserCreated } from '@/lib/auth/auth-event-logger';
import type { AuthEvent } from '@/components/dashboard/admin/auth-events/auth-events.helpers';
import { logger } from '@/lib/logger';
import {
  ALREADY_SIGNED_IN,
  dispatchInvite,
  resolveInviteDelivery,
  type InviteDelivery,
} from '@/lib/auth/invite-delivery';
import { createExpectedProfile, removeExpectedProfile } from '@/lib/services/expected-profile';
import {
  addRoleToExistingAccount,
  addRoleToInvitedAccount,
} from '@/lib/services/existing-account-role';
import { shadowInviteAddress } from '@/lib/auth/shadow-email';
import type { z } from 'zod';
import {
  ActionEmailSchema,
  AuthEventFiltersSchema,
  InviteUserActionSchema,
  ProfileIdSchema,
} from '@/schemas/DashboardUserActionSchema';
import { createShadowProfileFor } from '@/lib/services/shadow-profile';
import { findProfileByEmail } from '@/lib/services/profile-email-lookup';
import { requireInviteScope } from '@/lib/auth/invite-scope';
import { shadowRpcMessage } from '@/lib/auth/shadow-rpc-errors';
import { PG_PROFILE_HAS_SALES, PG_UNIQUE_VIOLATION } from '@/lib/api/pg-error-codes';
import { isOnlyActiveAdmin } from '@/lib/auth/last-active-admin';
import { requireActionCaller, type ActionCaller } from '@/lib/auth/action-auth';
import { saveWithAccountBan } from '@/lib/auth/account-ban';
import { keepAnActiveAdmin } from '@/lib/auth/last-admin-guard';

// Every export of this file is a server action, so each one establishes its
// caller through the action gate first. Refusals keep the texts they always had.
const AUTH_REQUIRED = 'Unauthorized: Authentication required';
const ADMIN_ONLY = {
  unauthorized: 'Unauthorized',
  forbidden: 'Unauthorized: Admin access required',
};
const INVITER = {
  roles: ['admin', 'teacher'],
  texts: {
    unauthorized: AUTH_REQUIRED,
    forbidden: 'Unauthorized: Only admins and teachers can send invites',
  },
} as const;

/** The caller as the invite-scope check takes it. */
const inviterOf = (caller: ActionCaller) => ({ id: caller.profileId, is_admin: caller.isAdmin });

/** `value` parsed by `schema`; bad input throws the text the action uses for it. */
function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown, message: string): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new Error(message);
  return parsed.data;
}

const USER_NOT_FOUND = 'User not found';

const parseInvite = (email: string, fullName: string, role: string, phone?: string) =>
  parseOrThrow(
    InviteUserActionSchema,
    { email, fullName, role, phone },
    'Failed to invite user: invalid input'
  );

/**
 * What went wrong is returned: Next strips the text of a thrown error in a
 * production build. `isMailSent` is false for a person who can sign in already:
 * they got the role and no mail.
 */
type InviteUserError =
  | 'accountDeactivated'
  /** Nothing was saved. */
  | 'mailNotSent'
  /** The person had an account: they have the role, the mail did not go out. */
  | 'roleSavedMailNotSent'
  /** The mail is out. */
  | 'roleNotSaved';
type InviteUserResult =
  | { success: true; userId: string; isMailSent: boolean }
  | { success: false; error: InviteUserError };

export async function sendUserInvite(rawUserId: string) {
  const caller = await requireActionCaller(
    { name: 'sendUserInvite', roles: INVITER.roles, write: true },
    INVITER.texts
  );
  const userId = parseOrThrow(ProfileIdSchema, rawUserId, USER_NOT_FOUND);
  const currentUser = caller.user;
  const supabase = await createClient();

  // Read with the admin client: the caller's role and scope (own student, or
  // the parent of one) were verified above, and the profiles SELECT policy does
  // not grant teachers read access to a shadow student's row.
  const supabaseAdmin = createAdminClient({ actorProfileId: caller.profileId });
  await requireInviteScope(supabase, supabaseAdmin, inviterOf(caller), userId);

  // NOTE: do not re-add `sign_in_count` here. The July 2026 identity rebuild
  // dropped it (along with last_sign_in_at) and it exists only in the stale
  // generated types — selecting it makes Postgres reject the whole query with
  // 42703, which is what broke every invite. `user_id` is the live signal:
  // null == shadow (no auth account yet).
  const { data: targetProfile, error: targetProfileError } = await supabaseAdmin
    .from('profiles')
    .select('email, is_shadow, invite_email, user_id, full_name, is_teacher')
    .eq('id', userId)
    .single();

  if (!targetProfile) {
    logger.error('sendUserInvite: admin lookup of target profile failed', {
      userId,
      targetProfileError,
    });
    throw new Error(
      targetProfileError ? `User not found: ${targetProfileError.message}` : 'User not found'
    );
  }

  // Shadow profiles are invited at invite_email, or at a real address kept in
  // email (calendar import / lesson form shadows) — never at a placeholder.
  const inviteAddress = targetProfile.is_shadow
    ? shadowInviteAddress(targetProfile)
    : targetProfile.email;

  if (targetProfile.is_shadow && !inviteAddress) {
    throw new Error('Set an invite email for this unclaimed profile before sending an invite');
  }

  // Both invite_email and email are nullable in the schema, so this can be null
  // — the old hand-written types claimed email was NOT NULL, which is why
  // handing null to Supabase compiled fine.
  if (!inviteAddress) {
    throw new Error('This profile has no email address to invite');
  }

  // `userId` is a profiles.id; auth.admin takes an auth.users id. They are
  // independent id spaces post-rebuild, so always go through user_id. Shadow
  // profiles have no auth account yet and always get a plain invite.
  const delivery: InviteDelivery = targetProfile.user_id
    ? await resolveInviteDelivery(supabase, supabaseAdmin, userId, targetProfile.user_id)
    : 'invite';

  const metadata = await inviteMetadataFor(supabaseAdmin, currentUser.id, targetProfile.is_teacher);
  // The auth server takes the metadata of an invite only when it creates the
  // account; the mail to an account that is there would use the older one.
  if (targetProfile.user_id && delivery === 'invite') {
    const { error } = await supabaseAdmin.auth.admin.updateUserById(targetProfile.user_id, {
      user_metadata: metadata,
    });
    if (error) logger.warn('Could not refresh the metadata of a repeated invite', { error });
  }
  const inviteError = await dispatchInvite(
    supabaseAdmin,
    inviteAddress,
    delivery,
    appBaseUrl(),
    metadata
  );
  if (inviteError) {
    logInviteFailed(inviteAddress, currentUser.id, inviteError.message);
    throw new Error(`Failed to send invite: ${inviteError.message}`);
  }

  logInviteSent(inviteAddress, currentUser.id, userId);
  return { success: true, delivery };
}

/** Returned, not thrown: Next strips the text of a thrown error in a production build. */
type AddressTaken = { success: false; error: 'addressTaken' };
const ADDRESS_TAKEN: AddressTaken = { success: false, error: 'addressTaken' };

/**
 * Invite an unclaimed (shadow) Profile: persist the real invite_email on the
 * shadow row, then dispatch the invite. Teacher/admin only (RLS + sendUserInvite
 * re-check). An address somebody else holds is refused before it is saved;
 * other failures throw.
 */
export async function inviteShadowUser(
  rawUserId: string,
  inviteEmail: string
): Promise<AddressTaken | Awaited<ReturnType<typeof sendUserInvite>>> {
  // Normalised like GoTrue stores auth emails, so the signup claim matches it.
  const trimmed = parseOrThrow(ActionEmailSchema, inviteEmail, 'An invite email is required');

  const caller = await requireActionCaller(
    { name: 'inviteShadowUser', roles: INVITER.roles, write: true },
    INVITER.texts
  );
  const userId = parseOrThrow(ProfileIdSchema, rawUserId, USER_NOT_FOUND);
  const supabase = await createClient();
  const supabaseAdmin = createAdminClient({ actorProfileId: caller.profileId });
  await requireInviteScope(supabase, supabaseAdmin, inviterOf(caller), userId);

  // GoTrue refuses an address that has an account, but only after it was saved
  // here: the card would keep an address nobody can claim it with.
  const holder = await findProfileByEmail(supabaseAdmin, trimmed);
  if (holder && holder.id !== userId) return ADDRESS_TAKEN;

  // A teacher may not UPDATE a student's profile row (RLS): the RPC checks
  // "own student" and raises when nothing changed, instead of a silent no-op.
  const { error: updateError } = await supabase.rpc('teacher_set_shadow_invite_email', {
    p_student_id: userId,
    p_email: trimmed,
  });

  if (updateError) {
    logger.error('Error setting invite_email on shadow profile:', updateError);
    if (updateError.code === PG_UNIQUE_VIOLATION) return ADDRESS_TAKEN;
    throw new Error(shadowRpcMessage(updateError, 'Could not save the invite email — try again'));
  }

  return sendUserInvite(userId);
}

/**
 * The account is there from an earlier invite, but its owner may never have got
 * in (a lost mail, a dead link): send the mail again. Whoever can sign in needs
 * none, and a deactivated person is not written to.
 */
async function mailAgainIfNeverSignedIn(
  supabaseAdmin: ReturnType<typeof createAdminClient>,
  authUserId: string
): Promise<'sent' | 'notNeeded' | 'failed'> {
  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, is_active')
    .eq('user_id', authUserId)
    .single();
  if (profileError) {
    logger.error('Could not read the profile of an invited account:', profileError);
    return 'failed';
  }
  if (!profile.is_active) return 'notNeeded';
  try {
    await sendUserInvite(profile.id);
    return 'sent';
  } catch (error) {
    if (error instanceof Error && error.message === ALREADY_SIGNED_IN) return 'notNeeded';
    logger.error('Could not send the invite mail again:', error);
    return 'failed';
  }
}

export async function inviteUser(
  rawEmail: string,
  rawFullName: string,
  rawRole: 'student' | 'teacher' | 'admin' = 'student',
  rawPhone?: string
): Promise<InviteUserResult> {
  const { user: currentUser, profileId: actorProfileId } = await requireActionCaller(
    { name: 'inviteUser', roles: ['admin'], write: true },
    { unauthorized: AUTH_REQUIRED, forbidden: 'Unauthorized: Only admins can invite users' }
  );
  const { email, fullName, role, phone } = parseInvite(rawEmail, rawFullName, rawRole, rawPhone);

  const supabaseAdmin = createAdminClient({ actorProfileId });
  if (await isDeactivatedInvitee(supabaseAdmin, email)) {
    return { success: false, error: 'accountDeactivated' };
  }

  // A person who already has an account keeps their other roles.
  const person = { email, fullName, phone, role };
  const existingUserId = await addRoleToExistingAccount(supabaseAdmin, person, currentUser.id);
  if (existingUserId) {
    const mail = await mailAgainIfNeverSignedIn(supabaseAdmin, existingUserId);
    if (mail === 'failed') return { success: false, error: 'roleSavedMailNotSent' };
    return { success: true, userId: existingUserId, isMailSent: mail === 'sent' };
  }

  // The auth server refuses an address no profile is waiting for.
  const expectedId = await createExpectedProfile(supabaseAdmin, person);
  const { data: authData, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(
    email,
    {
      // Without it the link leads to the site root, which ignores the token.
      redirectTo: `${appBaseUrl()}/accept-invitation`,
      // The invitee chooses a password on first sign-in (#3732), as on every other invite path.
      data: await inviteMetadataFor(supabaseAdmin, currentUser.id, role === 'teacher'),
    }
  );

  if (inviteError) {
    await removeExpectedProfile(supabaseAdmin, expectedId);
    logInviteFailed(email, currentUser.id, inviteError.message);
    return { success: false, error: 'mailNotSent' };
  }
  if (!authData.user) throw new Error('User creation failed');
  const authUserId = authData.user.id;
  logInviteSent(email, currentUser.id, authUserId);

  const isRoleSaved = await addRoleToInvitedAccount(supabaseAdmin, person, authUserId);
  if (!isRoleSaved) return { success: false, error: 'roleNotSaved' };
  return { success: true, userId: authUserId, isMailSent: true };
}

export async function createShadowUser(rawEmail: string) {
  const caller = await requireActionCaller(
    { name: 'createShadowUser', roles: ['admin', 'teacher'], write: true },
    {
      unauthorized: 'Unauthorized',
      forbidden: 'Unauthorized: Only teachers and admins can create shadow users',
    }
  );
  const studentEmail = parseOrThrow(ActionEmailSchema, rawEmail, 'An email address is required');

  // A profile only, no sign-in account: the student claims it through the
  // invite. An address some profile already holds is refused, never merged.
  // (The older account helpers in lib/services/student-auth-account.ts are no
  // longer called. Kept for review, not deleted.)
  const userId = await createShadowProfileFor(
    createAdminClient({ actorProfileId: caller.profileId }),
    { profileId: caller.profileId, isTeacher: caller.isTeacher },
    studentEmail
  );

  logShadowUserCreated(studentEmail, caller.user.id, userId);
  return { success: true, userId };
}

/**
 * Soft-delete (deactivate) a Profile: bans the sign-in account, then sets
 * is_active=false + deleted_at — the same steps and guarantees as DELETE
 * /api/users/[id] (`saveWithAccountBan`: no ban means no deactivation, a failed
 * profile update lifts the ban again). Every failure throws fixed text; nothing
 * answers success unless both steps happened. NEVER hard-deletes the profile or
 * auth user — lesson/assignment/repertoire FKs are preserved (MASTER_SPEC ledger
 * D-09). Reactivation is the admin PUT /api/users/[id] with isActive=true.
 */
export async function deleteUser(rawUserId: string) {
  // `userId` is a profiles.id (target), while `user.id` is an auth id (caller):
  // the self-deactivation guard compares the caller's own profiles.id.
  const caller = await requireActionCaller(
    { name: 'deleteUser', roles: ['admin'], write: true },
    ADMIN_ONLY
  );
  const userId = parseOrThrow(
    ProfileIdSchema,
    rawUserId,
    'Failed to deactivate user: invalid profile id'
  );

  if (caller.profileId === userId) throw new Error('You cannot deactivate your own account');

  // The admin client: the caller was checked to be an admin above, and the ban
  // exists only there. The database refuses the last active admin too (#4086).
  const supabaseAdmin = createAdminClient({ actorProfileId: caller.profileId });
  const { error } = await keepAnActiveAdmin(
    { removesAdmin: true, isOnlyAdmin: () => isOnlyActiveAdmin(supabaseAdmin, userId) },
    () =>
      supabaseAdmin
        .from('profiles')
        .update({ is_active: false, deleted_at: new Date().toISOString() })
        .eq('id', userId)
        .select('id')
        .single(),
    (update) => saveWithAccountBan(userId, false, update)
  );
  if (error) throw new Error(error);

  return { success: true };
}

export interface AuthEventFilters {
  email?: string;
  eventType?: string;
  success?: boolean;
  fromDate?: string;
  toDate?: string;
  limit?: number;
}

export async function getAuthEvents(rawFilters: AuthEventFilters = {}): Promise<AuthEvent[]> {
  await requireActionCaller({ name: 'getAuthEvents', roles: ['admin'] }, ADMIN_ONLY);
  // Bad filters end where a query error does: an empty list.
  const parsedFilters = AuthEventFiltersSchema.safeParse(rawFilters);
  if (!parsedFilters.success) {
    logger.warn('getAuthEvents: invalid filters', { issues: parsedFilters.error.issues.length });
    return [];
  }
  const filters = parsedFilters.data;
  const supabase = await createClient();
  const limit = filters.limit ?? 100;

  // Use supabase client (RLS enforces admin-only SELECT)
  let query = supabase
    .from('auth_events' as never)
    .select('*' as never)
    .order('occurred_at' as never, { ascending: false } as never)
    .limit(limit);

  if (filters.email) {
    query = query.ilike('user_email' as never, `%${filters.email}%` as never);
  }
  if (filters.eventType) {
    query = query.eq('event_type' as never, filters.eventType as never);
  }
  if (filters.success !== undefined) {
    query = query.eq('success' as never, filters.success as never);
  }
  if (filters.fromDate) {
    query = query.gte('occurred_at' as never, filters.fromDate as never);
  }
  if (filters.toDate) {
    query = query.lte('occurred_at' as never, filters.toDate as never);
  }

  const { data, error } = await query;

  if (error) {
    logger.error('Error fetching auth events:', error);
    return [];
  }

  return (data ?? []) as unknown as AuthEvent[];
}

/**
 * Delete a student who has no account yet. A student with sales is kept (the
 * database refuses, SA409): that answer is returned, not thrown, because the
 * dialog offers archiving instead and production hides the text of a throw.
 */
export async function deleteShadowUser(
  rawUserId: string
): Promise<{ error: 'has_sales' } | undefined> {
  await requireActionCaller(
    { name: 'deleteShadowUser', roles: ['admin', 'teacher'], write: true },
    {
      unauthorized: AUTH_REQUIRED,
      forbidden: 'Unauthorized: Only admins and teachers can delete shadow profiles',
    }
  );
  const userId = parseOrThrow(ProfileIdSchema, rawUserId, 'Profile not found');
  const supabase = await createClient();

  const { data: target } = await supabase
    .from('profiles')
    .select('is_shadow')
    .eq('id', userId)
    .single();

  if (!target) throw new Error('Profile not found');
  if (!target.is_shadow) throw new Error('Only unclaimed (shadow) profiles can be deleted here');

  // The DELETE policy admits only admins, so a teacher's plain delete matched
  // 0 rows and reported success. The RPC checks "own student" and raises when
  // nothing was deleted.
  const { error } = await supabase.rpc('teacher_delete_shadow_student', { p_student_id: userId });

  if (error?.code === PG_PROFILE_HAS_SALES) return { error: 'has_sales' };
  if (error) {
    logger.error('Error deleting shadow profile:', error);
    throw new Error(shadowRpcMessage(error, 'Failed to delete profile — try again'));
  }
}
