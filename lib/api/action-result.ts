/**
 * The one result type of a server action: the value, or `{ error }`.
 * `runAction` / `authorizeAction` (lib/auth/action-auth.ts) already return
 * `ActionDenied` for a refusal; this names the union and narrows it.
 * A plain module (no `'use server'`, no `server-only`) so clients can import it.
 */
export type ActionDenied = { error: string };
export type ActionResult<T> = T | ActionDenied;

export function isActionError(result: unknown): result is ActionDenied {
  return (
    typeof result === 'object' &&
    result !== null &&
    'error' in result &&
    typeof (result as { error: unknown }).error === 'string'
  );
}
