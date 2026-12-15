import 'server-only';

/**
 * Whether teachers are offered "Connect Google Calendar" (#3738).
 *
 * The integration is dormant by the owner's decision (docs/PRD.md § Scope):
 * an account that is already connected keeps working and can disconnect, but
 * nobody new is invited into an OAuth flow that is not maintained. Turn it on
 * with GOOGLE_CALENDAR_CONNECT_ENABLED=true (server env, read per request).
 */
export function isGoogleConnectOffered(): boolean {
  return process.env.GOOGLE_CALENDAR_CONNECT_ENABLED === 'true';
}
