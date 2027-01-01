/**
 * Which checklist items a carried-out request has (OpenProject #1882). No
 * server code: the screen and the action both use it, so "every item ticked"
 * means the same list on both sides.
 */
import type { ChecklistKey, ExternalCopies } from './account-deletion.types';

export const CHECKLIST_KEYS = [
  'calendar',
  'calcom',
  'infakt',
  'transcripts',
  'drive',
  'avatar',
  'emails',
] as const satisfies readonly ChecklistKey[];

/** The values to look for per item; the e-mail item has none. */
export function checklistValuesOf(copies: ExternalCopies): Record<ChecklistKey, string[]> {
  return {
    calendar: copies.calendarEventIds,
    calcom: copies.calcomBookingIds,
    infakt: copies.infaktClientId ? [copies.infaktClientId] : [],
    transcripts: copies.transcriptExternalIds,
    drive: copies.driveFileIds,
    avatar: copies.avatarUrl ? [copies.avatarUrl] : [],
    emails: [],
  };
}

/**
 * The items present for these copies, in the order an admin works through
 * them. Sent e-mails are always listed: nothing here can reach mailboxes or
 * the mail provider's log.
 */
export function checklistKeysOf(copies: ExternalCopies): ChecklistKey[] {
  const values = checklistValuesOf(copies);
  return CHECKLIST_KEYS.filter((key) => key === 'emails' || values[key].length > 0);
}

/** Keeps only known keys, once each, in the list's order. */
export const knownChecklistKeys = (keys: readonly string[]): ChecklistKey[] =>
  CHECKLIST_KEYS.filter((key) => keys.includes(key));
