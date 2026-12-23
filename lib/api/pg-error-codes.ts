/**
 * Postgres / PostgREST error codes — the one place the literals live.
 * Compare `error.code` against these instead of typing '23505' by hand.
 */

export const PG_UNIQUE_VIOLATION = '23505';
export const PG_FOREIGN_KEY_VIOLATION = '23503';
export const PG_NOT_NULL_VIOLATION = '23502';
export const PG_CHECK_VIOLATION = '23514';
export const PG_INSUFFICIENT_PRIVILEGE = '42501';
export const PG_UNDEFINED_COLUMN = '42703';
export const PG_RAISE_EXCEPTION = 'P0001';
/** Trigger profiles_anonymized_stays_closed: an anonymised profile cannot be reopened. */
export const PG_PROFILE_ANONYMIZED = 'AN409';
export const PGRST_NO_ROWS = 'PGRST116';
export const PGRST_TIMEOUT = 'PGRST301';
