import { verifyUnsubscribeToken } from '@/lib/notifications/unsubscribe-token';
import { NOTIFICATION_TYPE_INFO, type NotificationType } from '@/types/notifications';

export type UnsubscribeSearchParams = { [key: string]: string | string[] | undefined };

export type UnsubscribeView =
  | { kind: 'confirm'; type: NotificationType; token: string }
  | { kind: 'success'; type: NotificationType | null }
  | { kind: 'error'; code: string; messageKey: ErrorMessageKey }
  | { kind: 'empty' };

/** Error codes that have their own wording in `Unsubscribe.errors.*`. */
const KNOWN_ERROR_CODES = ['missing_params', 'invalid_type', 'user_not_found'] as const;
export type ErrorMessageKey = (typeof KNOWN_ERROR_CODES)[number] | 'generic';

/** The redirect codes from the API route are lowercase snake case; anything else is not echoed. */
const SAFE_CODE = /^[a-z_]{1,40}$/;

export function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function toNotificationType(value: string | undefined): NotificationType | null {
  if (!value || !Object.hasOwn(NOTIFICATION_TYPE_INFO, value)) return null;
  return value as NotificationType;
}

/** The link of an e-mail before anything is changed: what it would switch off, or why it cannot. */
function resolveLink(token: string): UnsubscribeView {
  const link = verifyUnsubscribeToken(token);
  // The wording of `missing_params` is "the link is incomplete or has expired".
  if (!link) return { kind: 'error', code: 'invalid_token', messageKey: 'missing_params' };
  const type = toNotificationType(link.type);
  if (!type) return { kind: 'error', code: 'invalid_type', messageKey: 'invalid_type' };
  return { kind: 'confirm', type, token };
}

/**
 * Picks the branch of the page from the query string the API route redirects with.
 * An error wins over `success`, so a mixed link never claims a success it cannot back up.
 */
export function resolveUnsubscribeView(params: UnsubscribeSearchParams): UnsubscribeView {
  const error = firstValue(params.error);
  if (error) {
    const messageKey = (KNOWN_ERROR_CODES as readonly string[]).includes(error)
      ? (error as ErrorMessageKey)
      : 'generic';
    return { kind: 'error', code: SAFE_CODE.test(error) ? error : '', messageKey };
  }
  if (firstValue(params.success) === 'true') {
    return { kind: 'success', type: toNotificationType(firstValue(params.type)) };
  }
  const token = firstValue(params.token);
  return token ? resolveLink(token) : { kind: 'empty' };
}
