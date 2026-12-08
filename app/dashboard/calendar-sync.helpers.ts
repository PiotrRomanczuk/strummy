import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/database.types';
import { mayTeachStudentAs } from '@/lib/access/teacher-student-check';
import {
  findProfileByEmail,
  normalizeEmail,
  type EmailProfileMatch,
} from '@/lib/services/profile-email-lookup';
import { createShadowUser } from './actions';

/**
 * Who may sync lessons from Google Calendar, and for which student: admins for
 * any student, teachers for one they teach or nobody teaches yet. The sync
 * writes with the service role, so the lessons insert policy never runs;
 * `mayTeachStudentAs` asks its question (`may_teach_student`), as `/api/lessons`
 * does. Not `'use server'`: nothing here is a public endpoint.
 */

type Admin = SupabaseClient<Database>;

/** One answer for every refusal: it says nothing about the student. */
export const SYNC_REFUSED = 'You cannot sync lessons for this student';

/** The signed-in caller, in the shape `getUserWithRolesSSR` returns. */
export type SyncCaller = { profileId: string; isAdmin: boolean; isTeacher: boolean };

export type SyncStudent = { studentId: string } | { error: string };

export type CalendarSyncResult =
  { success: true; count: number } | { success: false; error: string };

export function canSyncCalendar(caller: SyncCaller): boolean {
  return Boolean(caller.profileId) && (caller.isAdmin || caller.isTeacher);
}

/** The window both syncs read: two weeks back, one week ahead. */
export function syncWindow(now = new Date()): { timeMin: string; timeMax: string } {
  const from = new Date(now);
  from.setDate(now.getDate() - 14);
  const to = new Date(now);
  to.setDate(now.getDate() + 7);
  return { timeMin: from.toISOString(), timeMax: to.toISOString() };
}

type ProfileAddresses = { email: string | null; invite_email: string | null };

/** Whether `address` is the profile's `email` or `invite_email`, compared normalised. */
export function hasAddress(profile: ProfileAddresses, address: string): boolean {
  const needle = normalizeEmail(address);
  if (!needle) return false;
  return [profile.email, profile.invite_email].some(
    (own) => own !== null && normalizeEmail(own) === needle
  );
}

/**
 * Lookup errors throw: read as "no profile" they would create a second one.
 * The import picks events by `studentEmail`, so with `studentId` the address
 * has to be that profile's own; otherwise there is no match.
 */
async function findStudent(
  admin: Admin,
  studentEmail: string,
  studentId?: string
): Promise<EmailProfileMatch | null> {
  if (!studentId) return findProfileByEmail(admin, studentEmail);
  const { data, error } = await admin
    .from('profiles')
    .select('id, is_student, is_parent, email, invite_email')
    .eq('id', studentId)
    .maybeSingle();
  if (error) throw new Error(`Profile lookup by id failed: ${error.message}`);
  if (!data || !hasAddress(data, studentEmail)) return null;
  return { id: data.id, is_student: data.is_student, is_parent: data.is_parent };
}

/**
 * The student a sync writes lessons for. The profile is read with the service
 * role, so every existing profile is found whatever the caller may see; only
 * an address no profile holds (`email` or `invite_email`) gets a new shadow
 * profile. With `studentId`, `studentEmail` must be that profile's address.
 */
export async function resolveSyncStudent(
  admin: Admin,
  caller: SyncCaller,
  studentEmail: string,
  studentId?: string
): Promise<SyncStudent> {
  if (!canSyncCalendar(caller)) return { error: SYNC_REFUSED };

  const match = await findStudent(admin, studentEmail, studentId);
  if (!match) {
    if (studentId) return { error: SYNC_REFUSED };
    const created = await createShadowUser(studentEmail);
    return { studentId: created.userId };
  }
  if (!match.is_student) return { error: SYNC_REFUSED };

  const actor = { profileId: caller.profileId, isAdmin: caller.isAdmin };
  if (!(await mayTeachStudentAs(admin, actor, match.id))) return { error: SYNC_REFUSED };
  return { studentId: match.id };
}
