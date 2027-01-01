export const DELETION_GRACE_PERIOD_DAYS = 30;

/** The admin's list of account-deletion requests (OpenProject #1882). */
export const DELETION_REQUESTS_PATH = '/dashboard/users/deletion-requests';

/** Every address `anonymize_account` writes, as a LIKE pattern for list filters. */
export const ANONYMIZED_EMAIL_LIKE = 'deleted-%@anonymized.invalid';

/**
 * The address `anonymize_account` gives a profile (anonymized_profile_email,
 * migration 20261223170000). Client-safe: the student card uses it too.
 */
export const anonymizedEmailFor = (profileId: string) => `deleted-${profileId}@anonymized.invalid`;

/**
 * True for an anonymised profile: it is kept (lessons and billing stay) and
 * the database refuses to delete it (migration 20261223200000).
 */
export const isAnonymizedProfile = (profileId: string, email: string | null | undefined) =>
  email === anonymizedEmailFor(profileId);
