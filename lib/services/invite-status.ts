import type { createClient } from '@/lib/supabase/server';

type SessionClient = Awaited<ReturnType<typeof createClient>>;

/** How long an invite or password link works (supabase/config.toml otp_expiry). */
export const INVITE_LINK_TTL_MS = 24 * 60 * 60 * 1000;

export type InviteState =
  | { kind: 'not_invited' }
  | { kind: 'sent'; sentAt: string; expiresAt: string }
  | { kind: 'expired'; sentAt: string }
  | { kind: 'active' };

export type InviteStatusRow = {
  invite_sent_at: string | null;
  has_credential: boolean;
};

/** The four states the teacher sees beside a student. */
export function inviteState(row: InviteStatusRow | undefined, now: Date = new Date()): InviteState {
  if (row?.has_credential) return { kind: 'active' };
  if (!row?.invite_sent_at) return { kind: 'not_invited' };
  const expires = new Date(row.invite_sent_at).getTime() + INVITE_LINK_TTL_MS;
  if (expires <= now.getTime()) return { kind: 'expired', sentAt: row.invite_sent_at };
  return { kind: 'sent', sentAt: row.invite_sent_at, expiresAt: new Date(expires).toISOString() };
}

/**
 * Invite state per profile id, read with the caller's session: the database
 * answers only for an admin or the teacher of an active link to the student
 * (profiles_invite_status, migration 20261206130000). Others come back as
 * not invited.
 */
export async function fetchInviteStates(
  supabase: SessionClient,
  profileIds: string[],
  now: Date = new Date()
): Promise<Map<string, InviteState>> {
  const states = new Map<string, InviteState>();
  if (profileIds.length === 0) return states;
  const { data, error } = await supabase.rpc('profiles_invite_status', {
    p_profile_ids: profileIds,
  });
  if (error) throw new Error(`invite status lookup failed: ${error.message}`);
  const found = (data ?? []) as (InviteStatusRow & { profile_id: string })[];
  const rows = new Map(found.map((row) => [row.profile_id, row]));
  for (const id of profileIds) states.set(id, inviteState(rows.get(id), now));
  return states;
}
