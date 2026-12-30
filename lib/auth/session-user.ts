import type { User } from '@supabase/supabase-js';

/** One way an account can sign in (e-mail and password, or a provider). */
export interface SessionIdentity {
  id: string;
  provider: string;
  createdAt?: string;
  lastSignInAt?: string;
}

/**
 * Who is signed in, as the application sees it. The auth server's own user
 * type stops at the session seam (`lib/auth/session*.ts`), so replacing that
 * server does not reach the callers (ADR-0004).
 */
export interface SessionUser {
  /** Account id: `profiles.user_id`, never `profiles.id`. */
  id: string;
  email?: string;
  emailVerified: boolean;
  /** What the account carries besides its address: names from sign-up, `password_pending`. */
  metadata: Record<string, unknown>;
  identities: SessionIdentity[];
}

export function toSessionUser(user: User): SessionUser {
  return {
    id: user.id,
    email: user.email,
    emailVerified: Boolean(user.email_confirmed_at),
    metadata: user.user_metadata ?? {},
    identities: (user.identities ?? []).map((identity) => ({
      id: identity.id,
      provider: identity.provider,
      createdAt: identity.created_at,
      lastSignInAt: identity.last_sign_in_at,
    })),
  };
}
