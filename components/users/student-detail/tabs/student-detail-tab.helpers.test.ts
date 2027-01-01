import { parseStudentTab, studentTabHref, type StudentTabKey } from './student-detail-tab.helpers';

const STAFF_TABS: StudentTabKey[] = ['overview', 'lessons', 'repertoire', 'skills', 'billing'];
const STUDENT_TABS: StudentTabKey[] = ['overview', 'lessons', 'repertoire', 'skills'];

describe('parseStudentTab', () => {
  it('reads every known tab', () => {
    STAFF_TABS.forEach((tab) => expect(parseStudentTab(tab, STAFF_TABS)).toBe(tab));
  });

  it.each([null, undefined, '', 'nope', 'OVERVIEW', 'lessons ', '__proto__'])(
    'falls back to the overview for %p',
    (value) => {
      expect(parseStudentTab(value, STAFF_TABS)).toBe('overview');
    }
  );

  it('falls back to the overview for a tab this viewer does not have', () => {
    expect(parseStudentTab('billing', STUDENT_TABS)).toBe('overview');
    expect(parseStudentTab('practice', STAFF_TABS)).toBe('overview');
  });
});

describe('studentTabHref', () => {
  it('sets ?tab= for a non-default tab', () => {
    expect(studentTabHref('/dashboard/users/1', '', 'lessons')).toBe(
      '/dashboard/users/1?tab=lessons'
    );
  });

  it('drops the parameter for the overview', () => {
    expect(studentTabHref('/dashboard/users/1', 'tab=lessons', 'overview')).toBe(
      '/dashboard/users/1'
    );
  });

  it('keeps other parameters and replaces an old tab', () => {
    expect(studentTabHref('/p', new URLSearchParams('a=1&tab=skills'), 'billing')).toBe(
      '/p?a=1&tab=billing'
    );
  });
});
