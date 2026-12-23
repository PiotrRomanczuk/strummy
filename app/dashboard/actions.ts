'use server';

import { inviteMetadataFor } from '@/lib/auth/invite-metadata';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { logInviteSent, logInviteFailed, logShadowUserCreated } from '@/lib/auth/auth-event-logger';
import type { AuthEvent } from '@/components/dashboard/admin/auth-events/auth-events.helpers';
import { logger } from '@/lib/logger';
import {
  dispatchInvite,
  resolveInviteDelivery,
  type InviteDelivery,
} from '@/lib/auth/invite-delivery';
import { createExpectedProfile, removeExpectedProfile } from '@/lib/services/expected-profile';
import { addRoleToExistingAccount } from '@/lib/services/existing-account-role';
import { shadowInviteAddress } from '@/lib/auth/shadow-email';
import type { z } from 'zod';
import {
  ActionEmailSchema,
  AuthEventFiltersSchema,
  InviteUserActionSchema,
  ProfileIdSchema,
} from '@/schemas/DashboardUserActionSchema';
import { createShadowProfileFor } from '@/lib/services/shadow-profile';
import { requireInviteScope } from '@/lib/auth/invite-scope';
import { shadowRpcMessage } from '@/lib/auth/shadow-rpc-errors';
import {
  isLastActiveAdminError,
  isOnlyActiveAdmin,
  LAST_ACTIVE_ADMIN,
} from '@/lib/auth/last-active-admin';
import { requireActionCaller, type ActionCaller } from '@/lib/auth/action-auth';
import type { TablesUpdate } from '@/types/database.types';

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

export async function sendUserInvite(rawUserId: string) {
  const caller = await requireActionCaller({ roles: INVITER.roles, write: true }, INVITER.texts);
  const userId = parseOrThrow(ProfileIdSchema, rawUserId, USER_NOT_FOUND);
  const currentUser = caller.user;
  const supabase = await createClient();

  // Read with the admin client: the caller's role and scope (own student, or
  // the parent of one) were verified above, and the profiles SELECT policy does
  // not grant teachers read access to a shadow student's row.
  const supabaseAdmin = createAdminClient();
  await requireInviteScope(supabase, supabaseAdmin, inviterOf(caller), userId);

  // NOTE: do not re-add `sign_in_count` here. The July 2026 identity rebuild
  // dropped it (along with last_sign_in_at) and it exists only in the stale
  // generated types — selecting it makes Postgres reject the whole query with
  // 42703, which is what broke every invite. `user_id` is the live signal:
  // null == shadow (no auth account yet).
  const { data: targetProfile, error: targetProfileError } = await supabaseAdmin
    .from('profiles')
    .select('email, is_shadow, invite_email, user_id, full_name')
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

  // APP_URL is a server-only env var (no NEXT_PUBLIC_ prefix) so it is read at
  // runtime, not baked at build time. Fall back to NEXT_PUBLIC_APP_URL for
  // local dev where the server var may not be set.
  const baseUrl =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'http://localhost:3000';

  const metadata = await inviteMetadataFor(supabaseAdmin, currentUser.id);
  const inviteError = await dispatchInvite(
    supabaseAdmin,
    inviteAddress,
    delivery,
    baseUrl,
    metadata
  );
  if (inviteError) {
    logInviteFailed(inviteAddress, currentUser.id, inviteError.message);
    throw new Error(`Failed to send invite: ${inviteError.message}`);
  }

  logInviteSent(inviteAddress, currentUser.id, userId);
  return { success: true, delivery };
}

/**
 * Invite an unclaimed (shadow) Profile: persist the real invite_email on the
 * shadow row, then dispatch the invite. Teacher/admin only (RLS + sendUserInvite
 * re-check). Surfaces errors to the caller; nothing is swallowed.
 */
export async function inviteShadowUser(rawUserId: string, inviteEmail: string) {
  // Normalised like GoTrue stores auth emails, so the signup claim matches it.
  const trimmed = parseOrThrow(ActionEmailSchema, inviteEmail, 'An invite email is required');

  const caller = await requireActionCaller({ roles: INVITER.roles, write: true }, INVITER.texts);
  const userId = parseOrThrow(ProfileIdSchema, rawUserId, USER_NOT_FOUND);
  const supabase = await createClient();
  await requireInviteScope(supabase, createAdminClient(), inviterOf(caller), userId);

  // A teacher may not UPDATE a student's profile row (RLS): the RPC checks
  // "own student" and raises when nothing changed, instead of a silent no-op.
  const { error: updateError } = await supabase.rpc('teacher_set_shadow_invite_email', {
    p_student_id: userId,
    p_email: trimmed,
  });

  if (updateError) {
    logger.error('Error setting invite_email on shadow profile:', updateError);
    throw new Error(shadowRpcMessage(updateError, 'Could not save the invite email — try again'));
  }

  return sendUserInvite(userId);
}

export async function inviteUser(
  rawEmail: string,
  rawFullName: string,
  rawRole: 'student' | 'teacher' | 'admin' = 'student',
  rawPhone?: string
) {
  const { user: currentUser } = await requireActionCaller(
    { roles: ['admin'], write: true },
    { unauthorized: AUTH_REQUIRED, forbidden: 'Unauthorized: Only admins can invite users' }
  );
  const { email, fullName, role, phone } = parseInvite(rawEmail, rawFullName, rawRole, rawPhone);

  const supabaseAdmin = createAdminClient();

  // A person who already has an account keeps their other roles; no mail is sent.
  const person = { email, fullName, phone, role };
  const existingUserId = await addRoleToExistingAccount(supabaseAdmin, person, currentUser.id);
  if (existingUserId) return { success: true, userId: existingUserId };

  // The auth server refuses an address no profile is waiting for.
  const expectedId = await createExpectedProfile(supabaseAdmin, person);
  const { data: authData, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(
    email,
    {
      // The invitee chooses a password on first sign-in (#3732), as on every other invite path.
      data: await inviteMetadataFor(supabaseAdmin, currentUser.id),
    }
  );

  if (inviteError) {
    await removeExpectedProfile(supabaseAdmin, expectedId);
    logInviteFailed(email, currentUser.id, inviteError.message);
    throw new Error(`Failed to invite user: ${inviteError.message}`);
  }
  if (!authData.user) throw new Error('User creation failed');
  const authUserId = authData.user.id;
  logInviteSent(email, currentUser.id, authUserId);

  const updates: TablesUpdate<'profiles'> = {
    full_name: fullName,
    phone: phone || null,
    is_student: role === 'student',
    is_teacher: role === 'teacher',
    is_admin: role === 'admin',
  };

  // `authUserId` lives in auth.users id-space. handle_new_user mints the
  // Profile row with its own independent gen_random_uuid() id, linked only via
  // user_id — so we must resolve the actual profiles.id before updating,
  // otherwise this update silently matches 0 rows and the admin-picked role
  // (and full_name/phone) are dropped.
  const { data: targetProfile, error: targetProfileError } = await supabaseAdmin
    .from('profiles')
    .select('id')
    .eq('user_id', authUserId)
    .single();

  if (targetProfileError || !targetProfile) {
    logger.error('Error locating profile for invited user:', targetProfileError);
    throw new Error(
      'User was invited but their profile could not be found — role and details were not saved'
    );
  }

  const { error: profileError } = await supabaseAdmin
    .from('profiles')
    .update(updates)
    .eq('id', targetProfile.id);

  if (profileError) logger.error('Error updating profile:', profileError);

  return { success: true, userId: authUserId };
}

export async function createShadowUser(rawEmail: string) {
  const caller = await requireActionCaller(
    { roles: ['admin', 'teacher'], write: true },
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
    createAdminClient(),
    { profileId: caller.profileId, isTeacher: caller.isTeacher },
    studentEmail
  );

  logShadowUserCreated(studentEmail, caller.user.id, userId);
  return { success: true, userId };
}

/**
 * Soft-delete (deactivate) a Profile. Sets is_active=false + deleted_at and
 * bans the auth user indefinitely. NEVER hard-deletes the profile or auth user —
 * lesson/assignment/repertoire FKs are preserved (MASTER_SPEC ledger D-09).
 * Reactivation is the admin PUT /api/users/[id] with isActive=true.
 */
export async function deleteUser(rawUserId: string) {
  // `userId` is a profiles.id (target), while `user.id` is an auth id (caller).
  // These only coincided for pre-rebuild accounts, so the self-deactivation
  // guard below compares the caller's own profiles.id against `userId`
  // instead of the raw auth id.
  const caller = await requireActionCaller({ roles: ['admin'], write: true }, ADMIN_ONLY);
  const userId = parseOrThrow(
    ProfileIdSchema,
    rawUserId,
    'Failed to deactivate user: invalid profile id'
  );

  if (caller.profileId === userId) throw new Error('You cannot deactivate your own account');

  const supabaseAdmin = createAdminClient();
  // The database refuses it too (OpenProject #4086); this answers before any write.
  if (await isOnlyActiveAdmin(supabaseAdmin, userId)) throw new Error(LAST_ACTIVE_ADMIN);

  // Resolve the target's AUTH id before mutating: auth.admin takes an
  // auth.users id, but `userId` is a profiles.id. Post-rebuild these are
  // independent id spaces, so passing the profile id made getUserById miss,
  // silently skipping the ban — the account stayed able to sign in.
  const { data: targetProfile } = await supabaseAdmin
    .from('profiles')
    .select('user_id')
    .eq('id', userId)
    .single();

  const { error: profileError } = await supabaseAdmin
    .from('profiles')
    .update({ is_active: false, deleted_at: new Date().toISOString() })
    .eq('id', userId);

  if (profileError) {
    logger.error('Error deactivating profile:', profileError);
    const lastAdmin = isLastActiveAdminError(profileError);
    throw new Error(lastAdmin ? LAST_ACTIVE_ADMIN : 'Failed to deactivate user');
  }

  // A shadow profile has no auth account yet — nothing to ban, and that is not
  // a failure. Anything else MUST be banned or deactivation is cosmetic.
  if (!targetProfile?.user_id) {
    return { success: true };
  }

  const { error: banError } = await supabaseAdmin.auth.admin.updateUserById(targetProfile.user_id, {
    ban_duration: '876000h', // ~100 years = indefinite
  });

  if (banError) {
    logger.error('Error banning auth user:', banError);
    return {
      success: true,
      warning: 'Profile deactivated but login ban failed — user may still sign in',
    };
  }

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
  await requireActionCaller({ roles: ['admin'] }, ADMIN_ONLY);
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

export async function deleteShadowUser(rawUserId: string) {
  await requireActionCaller(
    { roles: ['admin', 'teacher'], write: true },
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

  if (error) {
    logger.error('Error deleting shadow profile:', error);
    throw new Error(shadowRpcMessage(error, 'Failed to delete profile — try again'));
  }
}
