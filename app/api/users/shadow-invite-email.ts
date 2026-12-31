import 'server-only';
import { z } from 'zod';
import { createTypedClient } from '@/lib/supabase/typed-server';
import { createAdminClient } from '@/lib/supabase/admin';
import type { AuthedProfile } from '@/lib/auth/loadAuthedProfile';
import { inviteMetadataFor } from '@/lib/auth/invite-metadata';
import { appBaseUrl } from '@/lib/config/app-base-url';
import { logShadowInviteEmailSet, logShadowInviteSent } from '@/lib/auth/auth-event-logger';
import { createLogger } from '@/lib/logger';
import { PG_PROFILE_ANONYMIZED } from '@/lib/api/pg-error-codes';
import { PROFILE_ANONYMIZED } from '@/lib/auth/shadow-rpc-errors';
import { refuseTakenAddress } from './create-user-guards';

const log = createLogger('api-users-invite-email');

const PatchUserSchema = z.object({
  userId: z.string().uuid(),
  inviteEmail: z.string().trim().toLowerCase().email('Invalid invite email'),
});

type SessionClient = Awaited<ReturnType<typeof createTypedClient>>;

const refuse = (error: string, status: number) => Response.json({ error }, { status });

/** The shadow profile `userId`, or the refusal when there is none. */
async function readShadow(supabase: SessionClient, userId: string): Promise<Response | null> {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, is_shadow')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    log.error('Could not read the profile for the invite address', { error, userId });
    return refuse('Internal server error', 500);
  }
  if (!profile) return refuse('Profile not found', 404);
  if (!profile.is_shadow) return refuse('invite_email can only be set on shadow profiles', 400);
  return null;
}

/** Audit rows are best-effort: a failed log must not fail the request. */
async function audit(write: () => Promise<unknown>, event: string) {
  try {
    await write();
  } catch (error) {
    log.error(`Failed to log ${event}`, { error });
  }
}

async function sendInvite(
  user: AuthedProfile['user'],
  inviteEmail: string,
  isTeacher: boolean
): Promise<boolean> {
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.auth.admin.inviteUserByEmail(inviteEmail, {
    redirectTo: `${appBaseUrl()}/accept-invitation`,
    data: await inviteMetadataFor(supabaseAdmin, user.id, isTeacher),
  });
  if (error) log.error('Failed to send shadow invite', { error });
  return !error;
}

/**
 * PATCH /api/users: an admin sets invite_email on a shadow profile and sends
 * the invite; when the student signs up with that address, handle_new_user
 * attaches them to this profile (ADR-0002).
 *
 * Admins only (the gate in route.ts): they may edit every profile, so the
 * caller's right to edit the target is settled before the service-role lookup
 * below. Teachers set the address of their own students through the Server
 * Action `inviteShadowUser` (RPC `teacher_set_shadow_invite_email`).
 */
export async function setShadowInviteEmail({ user }: AuthedProfile, request: Request) {
  try {
    const parsed = PatchUserSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.issues[0].message, 400);
    const { userId, inviteEmail } = parsed.data;

    const supabase = await createTypedClient();
    const notShadow = await readShadow(supabase, userId);
    if (notShadow) return notShadow;

    // Service role: an address may be held by a profile the session client cannot see.
    const takenAddress = await refuseTakenAddress(createAdminClient(), inviteEmail, userId);
    if (takenAddress) return takenAddress;

    const { data: updated, error: updateError } = await supabase
      .from('profiles')
      .update({ invite_email: inviteEmail })
      .eq('id', userId)
      .select()
      .single();
    if (updateError?.code === PG_PROFILE_ANONYMIZED) return refuse(PROFILE_ANONYMIZED, 409);
    if (updateError) {
      log.error('Error setting invite_email', { error: updateError, userId });
      return refuse('Internal server error', 500);
    }
    await audit(() => logShadowInviteEmailSet(inviteEmail, user.id, userId), 'invite_email_set');

    if (!(await sendInvite(user, inviteEmail, updated.is_teacher))) {
      return refuse('Invite email saved but sending failed', 502);
    }
    await audit(() => logShadowInviteSent(inviteEmail, user.id, userId), 'shadow_invite_sent');
    return Response.json(updated, { status: 200 });
  } catch (error) {
    log.error('Error in PATCH /api/users', { error });
    return refuse('Internal server error', 500);
  }
}
