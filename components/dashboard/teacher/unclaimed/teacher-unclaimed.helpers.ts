import type { UnclaimedStudent } from '@/lib/services/teacher-dashboard-accounts-queries';
import type { StudentToInvite } from '@/lib/services/teacher-invite-queries';

/** Rows on the card; the rest is a link to the list of people. */
export const UNCLAIMED_ROWS_SHOWN = 5;

/** What stands between the student and their account, in the order the teacher can do something about it. */
const REASONS = [
  'afterFirstLesson',
  'expired',
  'notInvited',
  'neverSignedIn',
  'sent',
  'noAddress',
] as const;
export type UnclaimedReason = (typeof REASONS)[number];

export type UnclaimedRow = UnclaimedStudent & { reason: UnclaimedReason };

const reasonFor = (student: UnclaimedStudent, metIds: Set<string>): UnclaimedReason => {
  if (!student.inviteAddress) return 'noAddress';
  if (student.state !== 'not_invited') return student.state;
  // An account without an invitation on record: signed up, and never came back.
  if (student.isResend) return 'neverSignedIn';
  return metIds.has(student.studentId) ? 'afterFirstLesson' : 'notInvited';
};

/**
 * One row per student, first those who had their first lesson and were never
 * invited (`toInvite`; owner decision 2026-10-16: invite after the first
 * lesson), last those without an address.
 */
export const unclaimedRows = (
  students: UnclaimedStudent[],
  toInvite: Pick<StudentToInvite, 'studentId'>[] = []
): UnclaimedRow[] => {
  const metIds = new Set(toInvite.map((s) => s.studentId));
  return students
    .map((student) => ({ ...student, reason: reasonFor(student, metIds) }))
    .sort(
      (a, b) =>
        REASONS.indexOf(a.reason) - REASONS.indexOf(b.reason) ||
        (a.name ?? '').localeCompare(b.name ?? '', 'pl')
    );
};
