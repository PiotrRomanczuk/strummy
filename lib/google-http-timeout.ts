/**
 * Request limit for every Google API call (Calendar, Drive, OAuth token refresh).
 * googleapis/gaxios has no timeout by default, so a hung request would hold a
 * server action or cron run open. Passed as `transporterOptions` when an auth
 * client is created: the API clients built with `auth` use that transporter.
 */
export const GOOGLE_REQUEST_TIMEOUT_MS = 30_000;

export const GOOGLE_TRANSPORTER_OPTIONS = { timeout: GOOGLE_REQUEST_TIMEOUT_MS } as const;
