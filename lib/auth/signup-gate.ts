import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { SignUpSchema } from '@/schemas/AuthSchema';
import { isDisposableEmail } from '@/lib/auth/disposable-email-checker';
import { SIGNUP_CLOSED_ERROR } from '@/lib/auth/registration.constants';
import { createLogger } from '@/lib/logger';
import { normalizeEmail } from '@/lib/services/profile-email-lookup';

const log = createLogger('auth:signup-gate');

export type SignUpInput = {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
};

/**
 * Registration is closed to strangers, but NOT to people a teacher has already
 * added.
 *
 * There are two ways a student gets an account, and only one of them is an
 * invitation email. The other is the shadow claim: a teacher creates the
 * student as a profile with no auth user, the student registers with that same
 * address, and `handle_new_user` links the two — carrying their existing
 * lessons and repertoire across (migration 20260727110000).
 *
 * Closing sign-up outright killed that second path, which is a regression, not
 * a feature: it is not self-service registration, because it only works for an
 * address the teacher entered first. So the gate is "is someone expecting
 * you?" rather than "are you allowed to register?".
 *
 * The check runs with the admin client on purpose — an anonymous caller cannot
 * see shadow profiles under RLS, which is the point.
 */
async function findClaimableProfile(email: string): Promise<boolean> {
  const admin = createAdminClient();
  // `invite_email` is plain `text` and stored normalised, so a phone that
  // capitalises "Jan@…" must not turn an invited student away.
  const needle = normalizeEmail(email);
  // Two exact lookups: the address is untrusted form input, and inside an
  // `.or()` filter a `,` or `)` in it would change which rows match. A deleted
  // or anonymised profile waits for nobody (same rule as the auth hook).
  const lookups = await Promise.all(
    (['invite_email', 'email'] as const).map((column) =>
      admin
        .from('profiles')
        .select('id')
        .eq(column, needle)
        .is('user_id', null)
        .is('deleted_at', null)
        .limit(1)
    )
  );
  const error = lookups.find((result) => result.error)?.error;
  const data = lookups.flatMap((result) => result.data ?? []);

  if (error) {
    // Fail closed. An unreadable profiles table must not become an open door.
    log.error('Claimable-profile lookup failed; refusing sign-up', error);
    return false;
  }

  return data.length > 0;
}

/**
 * Input shape only — no database, no limit. Runs before the rate limit, so a
 * typo in the form does not spend one of the caller's few sign-up attempts.
 * Returns `null` when the input is well formed.
 */
export function validateSignUpInput(input: SignUpInput): { error: string } | null {
  const parsed = SignUpSchema.safeParse(input);
  return parsed.success ? null : { error: parsed.error.issues[0].message };
}

/**
 * What can refuse well-formed input once the caller is within the rate limit:
 * a disposable address, and only then the profile lookup. A refusal after the
 * lookup is always the same closed-sign-up message, whatever the lookup found.
 *
 * Returns `null` when the sign-up may go ahead.
 */
export async function checkSignUpGate(input: SignUpInput): Promise<{ error: string } | null> {
  if (isDisposableEmail(input.email)) {
    return {
      error: 'Disposable email addresses are not allowed. Please use a permanent email address.',
    };
  }

  // Invite-only beta: nobody registers unless a teacher already added them.
  if (!(await findClaimableProfile(input.email))) {
    // No address in log context (backend rule 25): the domain is enough to spot abuse.
    log.warn('Blocked sign-up with no profile awaiting it', {
      emailDomain: normalizeEmail(input.email).split('@')[1] ?? null,
    });
    return { error: SIGNUP_CLOSED_ERROR };
  }

  return null;
}
