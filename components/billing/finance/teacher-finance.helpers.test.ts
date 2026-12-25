import {
  monthLabel,
  parseFilter,
  parseStudentFilter,
  parseTab,
  studentHref,
  tabHref,
  warsawDay,
} from './teacher-finance.helpers';

describe('teacher finance page helpers', () => {
  it('falls back to the summary for an unknown tab and to all for an unknown filter', () => {
    expect(parseTab('due')).toBe('due');
    expect(parseTab('students')).toBe('students');
    expect(parseTab('income')).toBe('income');
    expect(parseTab('review')).toBe('summary');
    expect(parseTab(undefined)).toBe('summary');
    expect(parseFilter('overdue')).toBe('overdue');
    expect(parseFilter('first')).toBe('all');
    expect(parseFilter(undefined)).toBe('all');
  });

  it('reads the student filter and builds addresses with a filter or a month', () => {
    expect(parseStudentFilter('negative')).toBe('negative');
    expect(parseStudentFilter('low')).toBe('low');
    expect(parseStudentFilter('overdue')).toBe('all');
    expect(tabHref('students', 'low')).toBe('/dashboard/billing?tab=students&filter=low');
    expect(tabHref('income', undefined, '2026-11')).toBe(
      '/dashboard/billing?tab=income&month=2026-11'
    );
  });

  it('builds the addresses of the tabs and of a student', () => {
    expect(tabHref('summary')).toBe('/dashboard/billing');
    expect(tabHref('due')).toBe('/dashboard/billing?tab=due');
    expect(tabHref('due', 'all')).toBe('/dashboard/billing?tab=due');
    expect(tabHref('due', 'overdue')).toBe('/dashboard/billing?tab=due&filter=overdue');
    expect(studentHref('abc')).toBe('/dashboard/users/abc');
  });

  it('names a month in the viewer language', () => {
    expect(monthLabel('2026-12', 'pl')).toBe('grudzień');
    expect(monthLabel('2026-12', 'en')).toBe('December');
  });

  it('reads a timestamp as its Warsaw day', () => {
    expect(warsawDay('2026-11-30T23:30:00Z', 'pl')).toBe('1.12.2026');
  });
});
