/**
 * The address of this deployment, for the links in the mails GoTrue sends.
 * APP_URL has no NEXT_PUBLIC_ prefix, so it is read at run time and not baked in
 * at build time; the other two are what a development machine has.
 *
 * GoTrue keeps a link to the host of its SITE_URL or to its redirect allow list
 * and swaps any other for the site root, so this must be one of those.
 */
export function appBaseUrl(): string {
  const url =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_SITE_URL ||
    'http://localhost:3000';
  return url.replace(/\/+$/, '');
}
