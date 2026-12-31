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
