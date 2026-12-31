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
