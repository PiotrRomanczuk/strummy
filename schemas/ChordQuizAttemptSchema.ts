import * as z from 'zod';

/** Longest response time a save accepts; a longer pause is recorded without a time. */
export const MAX_RESPONSE_TIME_MS = 10 * 60 * 1000;

/**
 * Input schema for a single chord-quiz attempt.
 * The student_id is derived server-side from the session, never trusted from the client.
 */
export const ChordQuizAttemptInputSchema = z.object({
  /** Made when the question is answered, so an answer sent twice is stored once. */
  id: z.uuid().default(() => crypto.randomUUID()),
  chord_id: z.string().min(1, 'chord_id is required').max(64),
  selected_answer: z.string().min(1, 'selected_answer is required').max(64),
  is_correct: z.boolean(),
  response_time_ms: z
    .number()
    .int()
    .min(0)
    .max(MAX_RESPONSE_TIME_MS, 'response_time_ms cannot exceed 10 minutes')
    .optional(),
});

export type ChordQuizAttemptInput = z.infer<typeof ChordQuizAttemptInputSchema>;

/** Batched submission — one network round-trip per quiz session. */
export const ChordQuizSessionSchema = z
  .array(ChordQuizAttemptInputSchema)
  .min(1, 'At least one attempt is required')
  .max(50, 'Cannot submit more than 50 attempts in a single session');

export type ChordQuizSession = z.infer<typeof ChordQuizSessionSchema>;

export const QUIZ_SESSION_LENGTH = 10;

/** Why a round was not saved; the summary turns it into words. */
export const CHORD_QUIZ_SAVE_ERRORS = [
  'save_failed',
  'drill_closed',
  'drill_not_yours',
  'drill_missing',
  'signed_out',
  'demo_account',
  'invalid',
] as const;

export type ChordQuizSaveError = (typeof CHORD_QUIZ_SAVE_ERRORS)[number];

/** The ones another try can fix; the rest would be refused every time. */
export const canSaveAgain = (error: ChordQuizSaveError): boolean =>
  error === 'save_failed' || error === 'signed_out';
