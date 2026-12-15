/**
 * How the practice-log actions fail (OpenProject #2897): a fixed `code` the screen can branch on, and a Polish
 * `error` text it can show as is. A database message never reaches the client; it goes to the server log.
 * A plain module (no `server-only`), so client components may import the codes.
 */

export const PRACTICE_ERROR_CODES = [
  'unauthorized',
  'forbidden',
  'demo_blocked',
  'invalid_input',
  'load_failed',
  'save_failed',
  'delete_failed',
  'not_same_day',
] as const;

export type PracticeErrorCode = (typeof PRACTICE_ERROR_CODES)[number];

export type PracticeFailure = { error: string; code: PracticeErrorCode };

export const PRACTICE_ERROR_TEXT: Record<PracticeErrorCode, string> = {
  unauthorized: 'Zaloguj się, aby korzystać z dziennika ćwiczeń.',
  forbidden: 'Nie masz dostępu do tego dziennika ćwiczeń.',
  demo_blocked: 'Konto demonstracyjne nie może zapisywać zmian.',
  invalid_input: 'Sprawdź dane sesji i spróbuj ponownie.',
  load_failed: 'Nie udało się wczytać historii.',
  save_failed: 'Nie udało się zapisać sesji. Spróbuj ponownie.',
  delete_failed: 'Nie udało się usunąć sesji. Spróbuj ponownie.',
  not_same_day: 'Sesję można cofnąć tylko w dniu, w którym została zapisana.',
};

/** The failure for `code`, with its fixed text unless a more precise one is given (a schema message). */
export const practiceFailure = (code: PracticeErrorCode, error?: string): PracticeFailure => ({
  code,
  error: error ?? PRACTICE_ERROR_TEXT[code],
});
