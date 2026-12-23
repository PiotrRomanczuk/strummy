import { isLastActiveAdminError, LAST_ACTIVE_ADMIN } from '@/lib/auth/last-active-admin';
import { BAN_FAILED } from './account-ban';

type Update<T> = () => PromiseLike<{ data: T; error: unknown }>;
type Saved<T> =
  { data: T; error: null; status: 200 } | { data: null; error: string; status: number };

export const LAST_ADMIN_REFUSED = { data: null, error: LAST_ACTIVE_ADMIN, status: 409 } as const;

/**
 * Runs a profile save so that the last active admin is answered with 409 and
 * fixed text (OpenProject #4086):
 *  - before anything is sent, when the change removes an admin and `isOnlyAdmin`
 *    says the target is the last one (no sign-in ban is set then);
 *  - after the save, when the database refused it (a concurrent change made the
 *    target the last admin). `save` has already undone its own steps by then;
 *  - when the sign-in ban failed: the database refuses to ban the last active
 *    admin's account, and the auth server reports that only as a failure, so
 *    `isOnlyAdmin` is asked again. Nothing was changed in either case.
 * `save` is `saveWithAccountBan` bound to the target; it gets the update wrapped.
 */
export async function keepAnActiveAdmin<T>(
  check: { removesAdmin: boolean; isOnlyAdmin: () => Promise<boolean> },
  update: Update<T>,
  save: (update: Update<T>) => Promise<Saved<T>>
): Promise<Saved<T>> {
  if (check.removesAdmin && (await check.isOnlyAdmin())) return LAST_ADMIN_REFUSED;
  let refused = false;
  const result = await save(async () => {
    const outcome = await update();
    refused ||= isLastActiveAdminError(outcome.error);
    return outcome;
  });
  if (refused) return LAST_ADMIN_REFUSED;
  if (check.removesAdmin && result.error === BAN_FAILED.error && (await check.isOnlyAdmin())) {
    return LAST_ADMIN_REFUSED;
  }
  return result;
}
