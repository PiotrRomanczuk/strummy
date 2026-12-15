import { isShadowPlaceholderEmail } from '@/lib/auth/shadow-email';

/**
 * The minimal Profile shape needed to resolve a deliverable address.
 */
export interface DeliverableProfile {
  is_shadow: boolean;
  email: string | null;
  invite_email: string | null;
  /** Demo cohort (`*@strummy.app`) and other development accounts. */
  is_development?: boolean | null;
}

/** Why a profile gets no email, or null when it does (the log's error_message). */
export function undeliverableReason(profile: DeliverableProfile): string | null {
  if (profile.is_development) return 'skipped_demo: development/demo account';
  const candidate = profile.is_shadow ? profile.invite_email : profile.email;
  if (!candidate || isShadowPlaceholderEmail(candidate)) {
    return 'skipped_shadow: no deliverable email (un-invited shadow)';
  }
  return null;
}

/**
 * Single chokepoint for resolving the address a student-bound email should go
 * to (ADR-0002 §3, spec 06 §6.2).
 *
 * - Shadow profile → the `invite_email` (the real address the teacher invited),
 *   or `null` if not yet invited.
 * - Real profile → `profiles.email`.
 * - A `shadow_*@placeholder.com` address is never deliverable → `null`.
 * - A development/demo account (`is_development`) never gets mail → `null`
 *   (rule 29: one definition for the whole send pipeline; the in-app copy
 *   is still created).
 *
 * Returning `null` means "skip the send and log it" — never bounce mail to a
 * placeholder address.
 */
export function getDeliverableEmail(profile: DeliverableProfile): string | null {
  if (undeliverableReason(profile)) return null;
  return profile.is_shadow ? profile.invite_email : profile.email;
}
