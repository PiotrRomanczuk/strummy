import type { AppLocale } from '@/i18n/locales';

import { createParagraph } from './email-template-blocks';
import { guardianNotice } from './i18n';
import { escapeHtml } from './mail-text';

export { escapeHtml };

/** Shown at the top of a lesson email that reaches a parent: whose lesson it is. */
export function createGuardianNotice(childName: string, locale: AppLocale = 'en'): string {
  return createParagraph(guardianNotice(locale, escapeHtml(childName)));
}
