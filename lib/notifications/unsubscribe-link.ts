import type { AppLocale } from '@/i18n/locales';
import { getBaseUrl } from '@/lib/email/templates/base-template';
import type { NotificationType } from '@/types/notifications';

import { generateUnsubscribeToken } from './unsubscribe-token';

/**
 * The address that lets one person switch off one kind of mail without signing
 * in. Opening it only asks, in the language of the mail; see
 * app/api/notifications/unsubscribe/route.ts. Null when no secret is configured:
 * a mail must still go out then, with the link to the settings alone.
 */
export function unsubscribeUrl(
  profileId: string,
  type: NotificationType,
  locale: AppLocale
): string | null {
  try {
    const token = encodeURIComponent(generateUnsubscribeToken(profileId, type));
    return `${getBaseUrl()}/api/notifications/unsubscribe?token=${token}&lang=${locale}`;
  } catch {
    return null; // generateUnsubscribeToken has logged why
  }
}

/** RFC 8058: with these a mail app shows its own unsubscribe button and posts to the address. */
export function unsubscribeHeaders(
  profileId: string,
  type: NotificationType,
  locale: AppLocale
): Record<string, string> | undefined {
  const url = unsubscribeUrl(profileId, type, locale);
  if (!url) return undefined;
  return {
    'List-Unsubscribe': `<${url}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}
