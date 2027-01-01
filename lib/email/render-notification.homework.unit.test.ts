/**
 * What the two homework mails say to the person who gets them: a teacher reads
 * about their student's work, a student reads who gave them what and by when.
 */
import type { AppLocale } from '@/i18n/locales';
import type { NotificationType } from '@/types/notifications';

import { renderNotificationHtml } from './render-notification';

const LINK = 'https://strummy.test/dashboard/assignments/a1';

/** The mail as text, one space between words. */
const read = (
  type: NotificationType,
  data: Record<string, unknown>,
  recipient: string,
  locale?: AppLocale
) => {
  const html = renderNotificationHtml(type, data, { full_name: recipient, email: null }, locale);
  const text = html
    .replace(/<(style|title)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<\/?(strong|em)>/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
  return { html, text };
};

describe('the mail a teacher gets when a student finishes homework', () => {
  const data = {
    assignmentTitle: 'Wonderwall',
    studentName: 'Emma',
    completedDate: '2026-12-24',
    assignmentLink: LINK,
  };

  it('is addressed to the teacher and says which student did what, and when', () => {
    const { html, text } = read('assignment_completed', data, 'Anna Nowak');
    expect(text).toContain('Dear Anna Nowak,');
    expect(text).toContain('Emma has completed an assignment.');
    expect(text).toContain('Wonderwall');
    expect(text).toContain('December 24, 2026');
    expect(html).toContain(`href="${LINK}"`);
    // This was the student's own congratulations, sent to the teacher.
    expect(text).not.toMatch(/Dear Emma|you.ve completed|You completed/);
  });

  it('is in Polish for a teacher who uses the app in Polish', () => {
    const { text } = read('assignment_completed', data, 'Anna Nowak', 'pl');
    expect(text).toContain('Emma: zadanie wykonane.');
    expect(text).toContain('24 grudnia 2026');
  });

  it('still reads well when the student has no name or the date is already text', () => {
    const { text } = read(
      'assignment_completed',
      { ...data, studentName: undefined, completedDate: 'August 1, 2026' },
      'Anna Nowak'
    );
    expect(text).toContain('Your student has completed an assignment.');
    expect(text).toContain('August 1, 2026');
  });
});

describe('the mail a student gets with new homework', () => {
  const data = { assignmentTitle: 'Wonderwall', assignmentLink: LINK };

  it('names the teacher and the due date', () => {
    const { text } = read(
      'assignment_created',
      { ...data, teacherName: 'Anna Nowak', dueDate: 'Friday, January 1, 2027' },
      'Emma'
    );
    expect(text).toContain('Your teacher Anna Nowak has given you a new assignment.');
    expect(text).toContain('Due date Friday, January 1, 2027');
    expect(text).toContain('Assigned by Anna Nowak');
  });

  it('is in Polish, date included, for a student who uses the app in Polish', () => {
    const { text } = read(
      'assignment_created',
      { ...data, teacherName: 'Anna Nowak', dueDate: 'piątek, 1 stycznia 2027' },
      'Emma',
      'pl'
    );
    expect(text).toContain('Cześć Emma, Masz nowe zadanie od: Anna Nowak.');
    expect(text).toContain('Termin piątek, 1 stycznia 2027');
    expect(text).toContain('Zadane przez Anna Nowak');
    expect(text).not.toMatch(/assignment|teacher|Due|Good luck/i);
  });

  it('leaves out what is not known instead of showing an empty line', () => {
    const { text } = read('assignment_created', data, 'Emma');
    expect(text).toContain('Your teacher has given you a new assignment.');
    expect(text).not.toMatch(/Due date|Assigned by/);
  });
});
