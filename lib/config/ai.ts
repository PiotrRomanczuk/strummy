/**
 * The one switch for AI (owner decision 2026-12-29: off until the core of
 * lessons, songs, theory and assignments has been tried by other teachers).
 *
 * Off unless NEXT_PUBLIC_AI_ENABLED is exactly `true`, so a release needs no
 * change on Vercel to keep it off. Inlined at build time: restart `next dev`
 * (or rebuild) after a change. Not a secret.
 *
 * Off means: `/dashboard/ai`, `/api/ai` and the other routes of the `ai` module
 * answer 404 (modules.ts), every path to a model refuses on the server
 * (`assertAiEnabled`), and the buttons are gone (`SHOW_AI_FEATURES`). The code
 * and the stored results stay.
 */
export function isAiEnabled(): boolean {
  return process.env.NEXT_PUBLIC_AI_ENABLED === 'true';
}

export const AI_DISABLED_MESSAGE = 'AI features are switched off.';

/** Last line of defence, called where a model is about to be chosen. */
export function assertAiEnabled(): void {
  if (!isAiEnabled()) throw new Error(AI_DISABLED_MESSAGE);
}
