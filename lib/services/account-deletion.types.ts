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
};

export type DeletionRequestList = {
  requests: DeletionRequest[];
  /** Open requests (not done) past their term: the alert counts these. */
  overdueCount: number;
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

export type CarryOutResult =
  | { status: 'anonymized'; lessonsCancelled: number; externalCopies: ExternalCopies }
  | { status: 'already_anonymized' };

/** Every failure as a fixed key; the screen turns it into a sentence. */
export type CarryOutError =
  | ManualReason
  | 'profile_not_found'
  | 'no_deletion_request'
  | 'grace_period_not_over'
  | 'busy'
  | 'failed'
  | 'invalid'
  | 'unauthorized'
  | 'forbidden'
  | 'demo';
