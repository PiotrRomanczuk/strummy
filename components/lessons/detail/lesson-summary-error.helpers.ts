/**
 * The summary server actions answer with English strings. This maps the known
 * ones to `Lessons.*` message keys so the teacher reads Polish; anything else
 * (a provider message, a guard text) becomes the generic key instead of being
 * shown raw.
 */
const SUMMARY_ERROR_KEYS: Record<string, string> = {
  'Lesson not found': 'summaryErrorNotFound',
  Forbidden: 'summaryErrorForbidden',
  'This collaboration has ended': 'summaryErrorEnded',
  'Empty or too long': 'summaryErrorTextInvalid',
  'The lesson has no songs or notes to summarise yet': 'summaryErrorNothingToSummarise',
  'No summary to send': 'summaryErrorNothingToSend',
  'The summary is being sent or was just sent': 'summaryErrorAlreadySent',
  'Notification failed': 'summaryErrorSendFailed',
};

export const summaryErrorKey = (error: string): string =>
  SUMMARY_ERROR_KEYS[error] ?? 'summaryErrorGeneric';

/**
 * Applying a transcript draft answers with English strings. This maps the ones
 * about the draft itself to `Lessons.*` message keys, so the teacher reads their
 * own language; null = no translation, the text is shown as it is.
 */
const DRAFT_ERROR_KEYS: Record<string, string> = {
  'The draft was not saved and nothing was changed': 'draftErrorNotSaved',
  'No draft ready to apply (missing or already applied)': 'draftErrorNotReady',
};

export const draftErrorKey = (error: string): string | null => DRAFT_ERROR_KEYS[error] ?? null;
