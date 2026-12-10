import { NOTIFICATION_TYPE_INFO, type NotificationType } from '@/types/notifications';

export type UnsubscribeSearchParams = { [key: string]: string | string[] | undefined };

export type UnsubscribeView =
  | { kind: 'success'; type: NotificationType | null }
  | { kind: 'error'; code: string; messageKey: ErrorMessageKey }
  | { kind: 'empty' };

/** Error codes that have their own wording in `Unsubscribe.errors.*`. */
const KNOWN_ERROR_CODES = ['missing_params', 'invalid_type', 'user_not_found'] as const;
export type ErrorMessageKey = (typeof KNOWN_ERROR_CODES)[number] | 'generic';

/** The redirect codes from the API route are lowercase snake case; anything else is not echoed. */
const SAFE_CODE = /^[a-z_]{1,40}$/;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function toNotificationType(value: string | undefined): NotificationType | null {
  if (!value || !Object.hasOwn(NOTIFICATION_TYPE_INFO, value)) return null;
  return value as NotificationType;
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
  return { kind: 'empty' };
}
