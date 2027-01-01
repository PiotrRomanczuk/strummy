/** `?error=` codes the proxy sends to /sign-in, mapped to `Auth.*` message keys. */
const URL_ERROR_KEYS: Record<string, string> = {
  account_deactivated: 'accountDeactivated',
  profile_unavailable: 'profileUnavailable',
};

/** The message key for a known `?error=` code; null for none or an unknown one. */
export function urlErrorMessageKey(code: string | null): string | null {
  if (!code) return null;
  return Object.hasOwn(URL_ERROR_KEYS, code) ? URL_ERROR_KEYS[code] : null;
}

/** How long `getUser()` may take before the form shows anyway (ms). */
export const SESSION_CHECK_TIMEOUT_MS = 3000;
