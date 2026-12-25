/**
 * Billing e-mails: what to pay (`payment_requested`, `payment_reminder`), who
 * has paid (`payment_received`), lessons running out (`credits_low`) and a
 * package near its last day (`package_expiring`).
 *
 * Amounts and dates arrive formatted in the reader's language. The payer may
 * be a parent; `guardianFor` then names the child.
 */

import { DEFAULT_LOCALE, type AppLocale } from '@/i18n/locales';

import {
  createCardSection,
  createDetailRow,
  createGreeting,
  createGuardianNotice,
  createKicker,
  createParagraph,
  createSectionHeading,
  escapeHtml,
  generateBaseEmailHtml,
  getConfiguredBaseUrl,
  markup,
} from './base-template';
import { billing } from './billing.i18n';

type TemplateData = Record<string, unknown>;

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Two detail rows have no value to show when the sale has none: they are left out. */
const row = (label: string, value: string) => (value ? createDetailRow(label, value) : '');

/** Text the teacher typed over several lines. */
const lines = (value: string) =>
  markup(`<span style="white-space: pre-line;">${escapeHtml(value)}</span>`);

const billingPage = (childId?: string) => {
  const baseUrl = getConfiguredBaseUrl();
  if (!baseUrl) return null;
  const child = childId ? `?child=${encodeURIComponent(childId)}` : '';
  return `${baseUrl}/dashboard/billing${child}`;
};

const button = (label: string, url: string | null) =>
  url ? { ctaButton: { text: label, url } } : {};

function paymentMail(d: TemplateData, name: string, locale: AppLocale, isLate: boolean): string {
  const t = billing[locale];
  const heading = isLate ? t.overdueHeading : t.dueHeading;
  const child = text(d.guardianFor);
  const transfer = text(d.transferInstructions);
  const payUrl = text(d.paymentUrl);
  const how = payUrl ? t.byLink : transfer ? t.byTransfer : t.askTeacher;

  return generateBaseEmailHtml({
    subject: heading,
    preheader: [text(d.itemName), text(d.amount), text(d.dueDate)].filter(Boolean).join(' · '),
    locale,
    bodyContent: `
      ${createKicker(t.kicker)}
      ${createSectionHeading(heading)}
      ${createGreeting(name, locale)}
      ${child ? createGuardianNotice(child, locale) : ''}
      ${createParagraph(isLate ? t.overdueIntro : t.dueIntro)}
      ${createCardSection(`
        ${row(t.item, text(d.itemName))}
        ${row(t.lessonAt, text(d.lessonAt))}
        ${row(t.amount, text(d.amount))}
        ${row(t.dueOn, text(d.dueDate))}
        ${transfer ? createDetailRow(t.transfer, lines(transfer)) : ''}
      `)}
      ${createParagraph(how)}
    `,
    ...(payUrl
      ? button(t.payCta, payUrl)
      : d.hasNoAccount === true
        ? {}
        : button(t.pageCta, billingPage(child ? text(d.studentId) : undefined))),
  });
}

function receivedMail(d: TemplateData, name: string, locale: AppLocale): string {
  const t = billing[locale];
  return generateBaseEmailHtml({
    subject: t.receivedHeading,
    preheader: [text(d.studentName), text(d.amount)].filter(Boolean).join(' · '),
    locale,
    bodyContent: `
      ${createKicker(t.kicker)}
      ${createSectionHeading(t.receivedHeading)}
      ${createGreeting(name, locale)}
      ${createParagraph(t.receivedIntro)}
      ${createCardSection(`
        ${row(t.student, text(d.studentName))}
        ${row(t.item, text(d.itemName))}
        ${row(t.amount, text(d.amount))}
      `)}
    `,
    ...button(t.pageCta, billingPage()),
  });
}

function creditsLowMail(d: TemplateData, name: string, locale: AppLocale): string {
  const t = billing[locale];
  const child = text(d.guardianFor);
  return generateBaseEmailHtml({
    subject: t.lowHeading,
    locale,
    bodyContent: `
      ${createKicker(t.kicker)}
      ${createSectionHeading(t.lowHeading)}
      ${createGreeting(name, locale)}
      ${child ? createGuardianNotice(child, locale) : ''}
      ${createParagraph(`${t.lessonsLeft}: <strong>${Number(d.lessonsLeft) || 0}</strong>`)}
      ${createParagraph(t.lowOutro)}
    `,
    ...button(t.pageCta, billingPage(child ? text(d.studentId) : undefined)),
  });
}

function expiringMail(d: TemplateData, name: string, locale: AppLocale): string {
  const t = billing[locale];
  const child = text(d.guardianFor);
  return generateBaseEmailHtml({
    subject: t.expiringHeading,
    preheader: [text(d.itemName), text(d.lastDay)].filter(Boolean).join(' · '),
    locale,
    bodyContent: `
      ${createKicker(t.kicker)}
      ${createSectionHeading(t.expiringHeading)}
      ${createGreeting(name, locale)}
      ${child ? createGuardianNotice(child, locale) : ''}
      ${createParagraph(t.expiringIntro)}
      ${createCardSection(`
        ${row(t.item, text(d.itemName))}
        ${row(t.lastDay, text(d.lastDay))}
        ${row(t.unusedLessons, String(Number(d.lessonsLeft) || 0))}
      `)}
      ${createParagraph(t.expiringOutro)}
    `,
    ...button(t.pageCta, billingPage(child ? text(d.studentId) : undefined)),
  });
}

/** The mail of a billing type, or null for any other type. */
export function renderBillingTemplate(
  type: string,
  d: TemplateData,
  recipientName: string,
  locale: AppLocale = DEFAULT_LOCALE
): string | null {
  switch (type) {
    case 'payment_requested':
      return paymentMail(d, recipientName, locale, false);
    case 'payment_reminder':
      return paymentMail(d, recipientName, locale, true);
    case 'payment_received':
      return receivedMail(d, recipientName, locale);
    case 'credits_low':
      return creditsLowMail(d, recipientName, locale);
    case 'package_expiring':
      return expiringMail(d, recipientName, locale);
    default:
      return null;
  }
}
