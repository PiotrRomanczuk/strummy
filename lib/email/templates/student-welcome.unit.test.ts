import { generateStudentWelcomeHtml } from './student-welcome';
import { renderNotificationHtml } from '@/lib/email/render-notification';
import { getNotificationSubject } from '@/lib/services/notification-helpers';

jest.mock('@/lib/notifications/unsubscribe-token', () => ({
  generateUnsubscribeToken: () => 'token',
}));

const ENV_KEYS = ['NEXT_PUBLIC_APP_URL', 'NEXT_PUBLIC_API_BASE_URL_REMOTE'] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

const withAppUrl = (url: string | undefined) => {
  for (const k of ENV_KEYS) delete process.env[k];
  if (url) process.env.NEXT_PUBLIC_APP_URL = url;
};

describe('generateStudentWelcomeHtml', () => {
  it('writes Polish copy with the app name and the teacher', () => {
    withAppUrl('https://strummy.online/');
    const html = generateStudentWelcomeHtml({
      studentName: 'Ola',
      teacherName: 'Piotr Nowak',
      locale: 'pl',
    });
    expect(html).toContain('<html lang="pl"');
    expect(html).toContain('Twoje konto jest gotowe');
    expect(html).toContain('Twój nauczyciel, <strong>Piotr Nowak</strong>');
    expect(html).toContain('Cześć Ola,');
    expect(html).toContain('https://strummy.online/dashboard');
    expect(html).not.toMatch(/Guitar CRM|Your Teacher|example\.com/);
  });

  it('names no teacher when the queue row has none or a stale placeholder', () => {
    withAppUrl('https://strummy.online');
    for (const teacherName of [undefined, '', 'Your Teacher']) {
      const html = generateStudentWelcomeHtml({ studentName: 'Ola', teacherName, locale: 'pl' });
      expect(html).toContain('Tu znajdziesz swoje lekcje');
      expect(html).not.toContain('Nauczyciel</td>');
      expect(html).not.toContain('Your Teacher');
    }
  });

  it('fails closed: no app URL configured → no button, never a placeholder link', () => {
    withAppUrl(undefined);
    const html = generateStudentWelcomeHtml({ studentName: 'Ola', locale: 'pl' });
    expect(html).not.toContain('class="btn"');
    expect(html).not.toContain('example.com');
  });

  it('escapes names', () => {
    withAppUrl('https://strummy.online');
    const html = generateStudentWelcomeHtml({
      studentName: '<b>Ola</b>',
      teacherName: '<script>x</script>',
    });
    expect(html).not.toContain('<script>x</script>');
    expect(html).not.toContain('<b>Ola</b>');
  });

  it('writes English copy for an English-speaking student', () => {
    withAppUrl('https://strummy.online');
    const html = generateStudentWelcomeHtml({ studentName: 'Emma', teacherName: 'Sarah Chen' });
    expect(html).toContain('Your account is ready');
    expect(html).toContain('Your teacher, <strong>Sarah Chen</strong>');
  });
});

describe('student_welcome through the notification renderer', () => {
  it('ignores the example.com loginLink stored by the old trigger', () => {
    withAppUrl('https://strummy.online');
    const html = renderNotificationHtml(
      'student_welcome',
      {
        studentName: 'Ola',
        teacherName: 'Your Teacher',
        loginLink: 'https://example.com/dashboard',
      },
      { full_name: 'Ola', email: 'ola@example.org' },
      'pl'
    );
    expect(html).not.toContain('example.com/dashboard');
    expect(html).toContain('https://strummy.online/dashboard');
    expect(html).toContain('Twoje konto jest gotowe');
  });

  it('has a localised subject without the old working title', () => {
    expect(getNotificationSubject('student_welcome', {}, 'pl')).toBe('Witaj w Strummy!');
    expect(getNotificationSubject('student_welcome', {}, 'en')).toBe('Welcome to Strummy!');
  });
});
