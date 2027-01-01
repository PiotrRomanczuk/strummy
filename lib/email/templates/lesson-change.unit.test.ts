import { getNotificationSubject } from '@/lib/services/notification-helpers';

import { renderLessonChange } from './lesson-change';

jest.mock('@/lib/supabase/admin', () => ({ createAdminClient: jest.fn() }));

// A summer and a winter day: both are written in Warsaw time.
const SUMMER = '2035-07-11T14:05:00+00:00';
const WINTER = '2035-01-10T15:00:00+00:00';

describe('a cancelled lesson', () => {
  it.each([
    ['pl', 'środa, 11 lipca 2035', '16:05', 'została odwołana'],
    ['en', 'Wednesday, July 11, 2035', '4:05 PM', 'has been cancelled'],
  ] as const)('is written for a %s reader in studio time', (locale, date, time, words) => {
    const html = renderLessonChange('lesson_cancelled', { lessonAt: SUMMER }, 'Ola', locale);
    for (const part of [date, time, words]) expect(html.replace(/\u202f/g, ' ')).toContain(part);
  });
});

describe('a moved lesson', () => {
  const data = { oldAt: WINTER, newAt: SUMMER, teacherName: 'Jan' };

  it('shows both times to a Polish reader, without English left over', () => {
    const html = renderLessonChange('lesson_rescheduled', data, 'Ola', 'pl');
    expect(html).toContain('środa, 10 stycznia 2035, godz. 16:00');
    expect(html).toContain('środa, 11 lipca 2035, godz. 16:05');
    expect(html).toContain('Cześć Ola');
    expect(html).not.toMatch(/Previous time|New time|rescheduled|Teacher/);
  });

  it('leaves the teacher out when the name is missing', () => {
    const html = renderLessonChange(
      'lesson_rescheduled',
      { ...data, teacherName: null },
      'Ola',
      'en'
    );
    expect(html).not.toMatch(/>Teacher<|null/);
  });
});

it('has a subject in both languages', () => {
  expect(getNotificationSubject('lesson_cancelled', {}, 'pl')).toBe('Lekcja odwołana');
  expect(getNotificationSubject('lesson_rescheduled', {}, 'pl')).toBe('Zmiana terminu lekcji');
  expect(getNotificationSubject('lesson_cancelled', {}, 'en')).toBe('Lesson Cancelled');
});
