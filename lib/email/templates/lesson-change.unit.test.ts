import { renderLessonChange } from './lesson-change';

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

describe('a cancelled lesson that takes place after all', () => {
  const data = { oldAt: SUMMER, newAt: SUMMER, isRestored: true, teacherName: 'Jan' };

  it.each([
    ['pl', 'środa, 11 lipca 2035', '16:05', 'jednak się odbędzie'],
    ['en', 'Wednesday, July 11, 2035', '4:05 PM', 'is back on'],
  ] as const)('is written for a %s reader, with one time', (locale, date, time, words) => {
    const html = renderLessonChange('lesson_rescheduled', data, 'Ola', locale);
    for (const part of [date, time, words, 'Jan']) {
      expect(html.replace(/\u202f/g, ' ')).toContain(part);
    }
    expect(html).not.toMatch(/line-through|Poprzedni termin|Previous time/);
  });

  it('names the child to a parent, as plain text', () => {
    const copy = { ...data, guardianFor: '<b>Ala</b>', teacherName: null };
    const html = renderLessonChange('lesson_rescheduled', copy, 'Ola', 'pl');
    expect(html).toContain('lekcja gitary ucznia &lt;b&gt;Ala');
    expect(html).not.toMatch(/<b>Ala|Nauczyciel/);
  });
});
