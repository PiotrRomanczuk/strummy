/**
 * Shapes of the admin's list of account-deletion requests and of carrying one
 * out (OpenProject #1882). Types only, so client components can import them.
 */

/** Why a request cannot go through `anonymize_account` and is handled by hand (D4). */
export type ManualReason = 'teacher_or_admin' | 'not_a_student' | 'is_parent';

/**
 * waiting: the 30-day term is not over; due: it is, and the request is still
 * open; manual: handled by hand, no button; done: already anonymised.
 */
export type DeletionRequestState = 'waiting' | 'due' | 'manual' | 'done';

export type DeletionRequest = {
  profileId: string;
  /** What the users list shows an admin; after anonymisation the placeholder. */
  name: string | null;
  email: string | null;
  requestedAt: string;
  /** requestedAt + the fixed term. */
  dueAt: string;
  /** Whole days until dueAt; 0 or less once the term is over. */
  daysLeft: number;
  state: DeletionRequestState;
  manualReason: ManualReason | null;
  /** For a done request: the stored record; null before the record existed. */
  outcome: DeletionOutcome | null;
};

export type DeletionRequestList = {
  requests: DeletionRequest[];
  /** Every open request (not done) past its term, also beyond the listed ones. */
  overdueCount: number;
  /** More open requests exist than the list shows. */
  openTruncated: boolean;
  /** More done requests exist than the list shows (only the newest are listed). */
  doneTruncated: boolean;
};

/** Copies outside the database the admin removes by hand after a success. */
export type ExternalCopies = {
  avatarUrl: string | null;
  calendarEventIds: string[];
  calcomBookingIds: string[];
  infaktClientId: string | null;
  transcriptExternalIds: string[];
  driveFileIds: string[];
};

/** The checklist items an admin ticks off; 'emails' is always on the list. */
export type ChecklistKey =
  'calendar' | 'calcom' | 'infakt' | 'transcripts' | 'drive' | 'avatar' | 'emails';

/** The stored record of a carried-out request (table account_deletion_outcomes). */
export type DeletionOutcome = {
  profileId: string;
  /** The admin's name as the list reads it; null right after the call or once the admin is gone. */
  carriedOutByName: string | null;
  carriedOutAt: string;
  lessonsCancelled: number;
  externalCopies: ExternalCopies;
  checkedItems: ChecklistKey[];
  /** Set when the admin finished the checklist; the outside ids are emptied then. */
  finishedAt: string | null;
};

/**
 * anonymized: carried out now; already_anonymized: carried out before.
 * `outcome` is the stored record either way (null only for a profile
 * anonymised before the record existed).
 */
export type CarryOutResult = {
  status: 'anonymized' | 'already_anonymized';
  outcome: DeletionOutcome | null;
};

/** Every failure as a fixed key; the screen turns it into a sentence. */
export type CarryOutError =
  | ManualReason
  | 'profile_not_found'
  | 'no_deletion_request'
  | 'grace_period_not_over'
  | 'busy'
  | 'failed'
  /** Client side only: the call itself threw (no answer), so the outcome is unknown. */
  | 'lost'
  | 'invalid'
  | 'unauthorized'
  | 'forbidden'
  | 'demo';

/** One change to a stored checklist: a single tick, or closing it. */
export type ChecklistChange =
  { kind: 'tick'; key: ChecklistKey; isChecked: boolean } | { kind: 'finish' };

/**
 * Saving one tick or finishing the checklist. `failed` also covers "the row
 * changed meanwhile" (another admin): nothing was written, reload and retry.
 */
export type ChecklistError =
  'not_found' | 'not_complete' | 'failed' | 'invalid' | 'unauthorized' | 'forbidden' | 'demo';
