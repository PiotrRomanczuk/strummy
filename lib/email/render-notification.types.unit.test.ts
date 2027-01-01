/** Every notification type has its own mail, and none of them shows a gap in its data. */
import { NOTIFICATION_CATEGORIES, type NotificationType } from '@/types/notifications';

import { renderNotificationHtml } from './render-notification';

const RECIPIENT = { full_name: 'Anna Nowak', email: 'anna@example.com' };
/** In the inbox only: never mailed, so they have no template (notification-helpers.ts). */
const IN_APP_ONLY: NotificationType[] = [
  'possible_duplicate_student',
  'theory_question_asked',
  'theory_question_answered',
  'song_request_submitted',
];
const MAILED = Object.values(NOTIFICATION_CATEGORIES)
  .flat()
  .filter((type) => !IN_APP_ONLY.includes(type));
const GENERIC = 'Notification from Strummy';

describe.each(MAILED)('the %s mail', (type) => {
  it.each(['en', 'pl'] as const)('has a template of its own (%s)', (locale) => {
    const html = renderNotificationHtml(type, {}, RECIPIENT, locale);
    expect(html).toContain('<html');
    expect(html).not.toContain(GENERIC);
  });

  it('never shows a missing value as text', () => {
    const html = renderNotificationHtml(type, {}, RECIPIENT);
    expect(html.replace(/<style[\s\S]*?<\/style>/g, '')).not.toMatch(/undefined|null|NaN|\[object/);
  });
});

it('a type without a template gets the generic mail with its plain values', () => {
  const html = renderNotificationHtml(
    'something_new' as NotificationType,
    { lesson: 'Etiuda', nothing: null, nested: { a: 1 } },
    RECIPIENT
  );
  expect(html).toContain(GENERIC);
  expect(html).toContain('<strong>lesson:</strong> Etiuda');
  expect(html).not.toMatch(/nothing|nested/);
});

it('greets a recipient without a name', () => {
  expect(
    renderNotificationHtml('milestone_reached', {}, { full_name: null, email: null })
  ).toContain('Dear there,');
});
