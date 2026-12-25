import { PG_ANONYMIZED_PROFILE_KEPT, PG_PROFILE_ANONYMIZED } from '@/lib/api/pg-error-codes';

/**
 * Caller-facing text for the shadow-student RPCs (teacher_set_shadow_invite_email,
 * teacher_delete_shadow_student). They raise instead of changing 0 rows, so a
 * teacher never sees a success that did not happen (#3730, #3731).
 */
export const SHADOW_NOT_YOURS = 'Unauthorized: You can only manage your own students';
export const SHADOW_NOT_UNCLAIMED = 'Only unclaimed (shadow) profiles can be changed here';
/** An anonymised profile stays closed: the database refuses to reactivate or invite it. */
export const PROFILE_ANONYMIZED =
  'This profile was anonymised and cannot be reactivated or invited';

/** An anonymised profile is kept with its lessons and billing: the database refuses to delete it. */
export const ANONYMIZED_PROFILE_KEPT =
  'This profile was anonymised and is kept with its lessons and billing; it cannot be deleted';

type RpcError = { message?: string | null; code?: string | null };

export function shadowRpcMessage(error: RpcError, fallback: string): string {
  if (error.code === PG_PROFILE_ANONYMIZED) return PROFILE_ANONYMIZED;
  if (error.code === PG_ANONYMIZED_PROFILE_KEPT) return ANONYMIZED_PROFILE_KEPT;
  const text = error.message ?? '';
  if (text.includes('not your student')) return SHADOW_NOT_YOURS;
  if (text.includes('not an unclaimed student')) return SHADOW_NOT_UNCLAIMED;
  return fallback;
}
