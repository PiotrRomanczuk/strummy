/** Why a chord quiz round was not saved; the summary turns it into words. */
export const CHORD_QUIZ_SAVE_ERRORS = [
  'save_failed',
  'drill_closed',
  'drill_not_yours',
  'drill_missing',
] as const;

export type ChordQuizSaveError = (typeof CHORD_QUIZ_SAVE_ERRORS)[number];
