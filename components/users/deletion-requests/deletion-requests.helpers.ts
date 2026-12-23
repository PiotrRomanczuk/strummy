import type { DeletionRequest, ExternalCopies } from '@/lib/services/account-deletion.types';

export const DELETION_REQUESTS_TEMPLATE =
  'minmax(0,1.6fr) 120px minmax(0,1fr) minmax(0,1.3fr) 130px';

/** Only a due student request gets the button (D1, D4); the function decides again anyway. */
export const canCarryOut = (request: DeletionRequest): boolean => request.state === 'due';

/** The typed word matches, ignoring case and surrounding spaces. */
export const isConfirmWord = (typed: string, word: string): boolean =>
  typed.trim().toLocaleUpperCase() === word.toLocaleUpperCase();

export type ChecklistItem = {
  key: 'calendar' | 'calcom' | 'infakt' | 'transcripts' | 'drive' | 'avatar' | 'emails';
  /** The ids or address to look for; empty for the e-mail item. */
  values: string[];
};

/**
 * The copies outside the database to remove by hand, in the order an admin
 * works through them. Sent e-mails are always listed: the function cannot
 * reach mailboxes or the mail provider's log.
 */
export function checklistItems(copies: ExternalCopies): ChecklistItem[] {
  const items: ChecklistItem[] = [
    { key: 'calendar', values: copies.calendarEventIds },
    { key: 'calcom', values: copies.calcomBookingIds },
    { key: 'infakt', values: copies.infaktClientId ? [copies.infaktClientId] : [] },
    { key: 'transcripts', values: copies.transcriptExternalIds },
    { key: 'drive', values: copies.driveFileIds },
    { key: 'avatar', values: copies.avatarUrl ? [copies.avatarUrl] : [] },
  ];
  return [...items.filter((item) => item.values.length > 0), { key: 'emails', values: [] }];
}
