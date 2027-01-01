/**
 * The app URL from the environment, or null when none is set. For a link or a
 * call to action that must never point at a placeholder domain.
 */
export function getConfiguredBaseUrl(): string | null {
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL_REMOTE ||
    ''
  ).trim();
  return baseUrl ? baseUrl.replace(/\/+$/, '') : null;
}
