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
  /** False once an admin has deactivated the person. */
  is_active?: boolean | null;
  /** Set when the person was deleted (soft delete). */
  deleted_at?: string | null;
}

/**
 * Why a person gets nothing at all, neither mail nor an in-app notification, or
 * null when they do. A deactivated or deleted person is not notified (owner
 * decision 2026-12-24). Ask it when the notification goes out, not when it is
 * queued: the account may have been closed in between.
 */
export function withheldReason(
  profile: Pick<DeliverableProfile, 'is_active' | 'deleted_at'>
): string | null {
  if (profile.is_active !== false && !profile.deleted_at) return null;
  return 'skipped_closed: deactivated or deleted account';
}

/** Why a profile gets no email, or null when it does (the log's error_message). */
export function undeliverableReason(profile: DeliverableProfile): string | null {
  const withheld = withheldReason(profile);
  if (withheld) return withheld;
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
 * - A deactivated or deleted person gets neither (`withheldReason`) → `null`.
 *
 * Returning `null` means "skip the send and log it" — never bounce mail to a
 * placeholder address.
 */
export function getDeliverableEmail(profile: DeliverableProfile): string | null {
  if (undeliverableReason(profile)) return null;
  return profile.is_shadow ? profile.invite_email : profile.email;
}
