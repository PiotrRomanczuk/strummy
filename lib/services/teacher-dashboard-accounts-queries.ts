import { cache } from 'react';

import { getTeacherStudentIds } from '@/lib/access/teacher-student-check';
import { isActiveProfile } from '@/lib/auth/loadAuthedProfile';
import { shadowInviteAddress } from '@/lib/auth/shadow-email';
import { logger } from '@/lib/logger';
import { fetchInviteStates, type InviteState } from '@/lib/services/invite-status';
import { createClient } from '@/lib/supabase/server';

/** A student who has not claimed their account: nobody can sign in to it, so nobody can log practice. */
export type UnclaimedStudent = {
  studentId: string;
  name: string | null;
  /** Where the invitation goes; null when the profile has no address to invite. */
  inviteAddress: string | null;
  /** Invited before: the invitation is sent again, not for the first time. */
  isResend: boolean;
  state: Exclude<InviteState['kind'], 'active'>;
};

type StudentAccounts = { claimedIds: string[]; unclaimed: UnclaimedStudent[] };

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string | null;
  invite_email: string | null;
  is_shadow: boolean;
  is_active: boolean;
  is_development: boolean;
  deleted_at: string | null;
};

const PROFILE_COLS =
  'id, full_name, email, invite_email, is_shadow, is_active, is_development, deleted_at';

/**
 * Deactivated students are in neither part: they cannot sign in, and an
 * invitation would not change that. Archived ones stay where their account puts
 * them: every new profile starts as archived, so hiding by it would hide new
 * students (users-list.helpers.ts, `queryFiltersFor`). The students of the
 * public demo count as claimed: their practice is seeded, nobody signs in as them.
 */
function splitByAccount(rows: ProfileRow[], states: Map<string, InviteState>): StudentAccounts {
  const accounts: StudentAccounts = { claimedIds: [], unclaimed: [] };
  for (const row of rows.filter(isActiveProfile)) {
    const state = states.get(row.id)?.kind ?? 'not_invited';
    if (state === 'active' || row.is_development) {
      accounts.claimedIds.push(row.id);
      continue;
    }
    accounts.unclaimed.push({
      studentId: row.id,
      name: row.full_name,
      inviteAddress: row.is_shadow ? shadowInviteAddress(row) : row.email,
      isResend: !row.is_shadow,
      state,
    });
  }
  return accounts;
}

/**
 * The students a teacher teaches now, by account. When it cannot be read,
 * everyone counts as claimed: one flag too many is better than not showing a
 * student who stopped practising. Read once per request, the attention list and
 * the card of unclaimed accounts both ask.
 */
const loadStudentAccounts = cache(
  async (teacherId: string, now: Date): Promise<StudentAccounts> => {
    const supabase = await createClient();
    const ids = await getTeacherStudentIds(supabase, teacherId);
    if (ids.length === 0) return { claimedIds: [], unclaimed: [] };
    try {
      const [profiles, states] = await Promise.all([
        supabase.from('profiles').select(PROFILE_COLS).in('id', ids),
        fetchInviteStates(supabase, ids, now),
      ]);
      if (profiles.error) throw new Error(profiles.error.message);
      return splitByAccount(profiles.data ?? [], states);
    } catch (error) {
      logger.warn('[teacher-dashboard] student accounts error', {
        error: error instanceof Error ? error.message : String(error),
      });
      return { claimedIds: ids, unclaimed: [] };
    }
  }
);

/** Students who can log practice: "no practice logged" says something only about them. */
export const getClaimedStudentIds = async (teacherId: string, now: Date): Promise<string[]> =>
  (await loadStudentAccounts(teacherId, now)).claimedIds;

/** Students still without an account of their own, for the invitation card. */
export const getUnclaimedStudents = async (
  teacherId: string,
  now: Date
): Promise<UnclaimedStudent[]> => (await loadStudentAccounts(teacherId, now)).unclaimed;
