/**
 * Error codes the homework actions return instead of sentences. The views
 * translate each through `Assignments.actionErrors.<code>`; no server or
 * database message reaches the screen. Client-safe: no server imports.
 */
export const ASSIGNMENT_ACTION_ERRORS = [
  'unauthorized',
  'forbidden',
  'demo_blocked',
  'invalid',
  'not_found',
  'not_your_student',
  'lesson_unavailable',
  'invalid_transition',
  'failed',
] as const;

export type AssignmentActionError = (typeof ASSIGNMENT_ACTION_ERRORS)[number];
