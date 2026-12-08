const SHADOW_EMAIL_PATTERN = /^shadow_[a-f0-9-]+@placeholder\.com$/;

export function isShadowPlaceholderEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  return SHADOW_EMAIL_PATTERN.test(email);
}

export function maskShadowEmail(email: string | null | undefined): string | null {
  if (isShadowPlaceholderEmail(email)) return null;
  return email ?? null;
}

/**
 * The address an unclaimed (shadow) profile is invited at: `invite_email`, or
 * — for shadows created with the real address in `email` (calendar import,
 * lesson form, before 2026-12-03) — that `email`, unless it is a placeholder.
 * handle_new_user claims either: (a) by invite_email, (b) by email.
 */
export function shadowInviteAddress(profile: {
  email?: string | null;
  invite_email: string | null;
}): string | null {
  if (profile.invite_email) return profile.invite_email;
  if (!profile.email || isShadowPlaceholderEmail(profile.email)) return null;
  return profile.email;
}
