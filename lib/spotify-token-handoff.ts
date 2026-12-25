/**
 * One-time hand-off of the Spotify refresh token from the OAuth callback to the
 * admin page. The token never travels in a URL (history, Referer, access logs):
 * the callback parks it in a short-lived httpOnly cookie scoped to the admin
 * page, and a Server Action reads it once and deletes it.
 */
export const SPOTIFY_TOKEN_COOKIE = 'spotify_refresh_token_once';
export const SPOTIFY_TOKEN_COOKIE_PATH = '/dashboard/admin/spotify-connect';
export const SPOTIFY_TOKEN_COOKIE_MAX_AGE_SECONDS = 300;

/**
 * OAuth `state`: `authorize` stores a random value in an httpOnly cookie scoped
 * to the callback and sends the same value to Spotify; the callback exchanges a
 * code only when the two match, so a link built by someone else is refused.
 */
export const SPOTIFY_STATE_COOKIE = 'spotify_oauth_state';
export const SPOTIFY_STATE_COOKIE_PATH = '/api/spotify/callback';
export const SPOTIFY_STATE_COOKIE_MAX_AGE_SECONDS = 600;
