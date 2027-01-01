/**
 * Every mail of the notification pipeline carries a working unsubscribe link in
 * its footer, and only those: looped over all types, so a new one is covered.
 */
import { verifyUnsubscribeToken } from '@/lib/notifications/unsubscribe-token';
import { NOTIFICATION_TYPE_INFO, type NotificationType } from '@/types/notifications';

import { renderNotificationHtml } from './render-notification';
import { generateTeacherLeadNotificationHtml } from './templates/teacher-lead-notification';

const TYPES = Object.keys(NOTIFICATION_TYPE_INFO) as NotificationType[];
const RECIPIENT = { id: 'profile-1', full_name: 'Zofia', email: 'zofia@example.com' };
const OLD_ENV = process.env;

/** The addresses of the unsubscribe links in a mail, as a mail app reads them. */
function unsubscribeLinks(html: string): URL[] {
  const page = document.createElement('div');
  page.innerHTML = html;
  return [...page.querySelectorAll('a')]
    .map((link) => new URL(link.href))
    .filter((url) => url.pathname === '/api/notifications/unsubscribe');
}

describe('the unsubscribe link in notification mails', () => {
  beforeEach(() => {
    process.env = {
      ...OLD_ENV,
      NEXT_PUBLIC_APP_URL: 'https://strummy.example',
      UNSUBSCRIBE_TOKEN_SECRET: 'render-test-secret',
    };
  });

  afterAll(() => {
    process.env = OLD_ENV;
  });

  it.each(TYPES)('%s: one link, for this recipient and this type', (type) => {
    const links = unsubscribeLinks(renderNotificationHtml(type, {}, RECIPIENT, 'pl'));

    expect(links).toHaveLength(1);
    expect(links[0].origin).toBe('https://strummy.example');
    expect(links[0].searchParams.get('lang')).toBe('pl');
    expect(verifyUnsubscribeToken(links[0].searchParams.get('token') ?? '')).toEqual({
      userId: 'profile-1',
      type,
    });
  });

  it.each([
    ['en', 'Unsubscribe from emails of this kind'],
    ['pl', 'Wypisz się z e-maili tego rodzaju'],
  ] as const)('is worded in the language of the mail (%s)', (locale, text) => {
    const html = renderNotificationHtml('lesson_reminder_24h', {}, RECIPIENT, locale);
    expect(html).toContain(`>${text}</a>`);
    expect(html).toContain('href="https://strummy.example/dashboard/settings/notifications"');
  });

  it('is absent when there is nobody to unsubscribe', () => {
    const sample = renderNotificationHtml('lesson_recap', {}, { ...RECIPIENT, id: undefined });
    const lead = generateTeacherLeadNotificationHtml({
      fullName: 'Anna Kowalska',
      email: 'anna@example.com',
      phone: null,
      preferredTime: null,
      teachingContext: 'private',
      studentCount: '6-15',
      biggestPain: null,
      wantsContact: true,
      source: null,
      locale: 'pl',
      leadId: 'lead-1',
    });

    expect(unsubscribeLinks(sample)).toEqual([]);
    expect(unsubscribeLinks(lead)).toEqual([]);
  });

  it('without a secret the mail still renders, with the settings link only', () => {
    process.env.UNSUBSCRIBE_TOKEN_SECRET = '';
    const html = renderNotificationHtml('lesson_recap', {}, RECIPIENT);

    expect(unsubscribeLinks(html)).toEqual([]);
    expect(html).toContain('/dashboard/settings/notifications');
  });
});
