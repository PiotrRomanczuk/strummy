/**
 * LessonsList in Polish — week-group headings, the overdue status and the
 * "Potwierdź →" action (teacher) versus "Czeka na potwierdzenie" (student).
 * The server-component mock is switched to pl.json for this file only.
 */
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { __setMockLocale } from '@/lib/testing/__mocks__/next-intl-server';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { LessonRow } from '@/lib/services/lessons-queries';
import { LessonsList } from './LessonsList';
import { studentLevelLabel } from './lesson-format.helpers';

const NOW = new Date('2026-12-09T10:00:00.000Z');

jest.mock('@/lib/services/lesson-detail-queries', () => ({
  getLessonDetail: jest.fn(async () => ({ songs: [] })),
}));

const lesson = (studentLevel: string | null): LessonRow => ({
  id: 'lesson-1',
  lessonNumber: 3,
  scheduledAt: '2026-12-07T12:00:00.000Z',
  status: 'scheduled',
  title: 'Barre chords',
  durationMinutes: 45,
  teacherId: 'teacher-1',
  studentId: 'student-1',
  studentName: 'Emma Stone',
  studentEmail: 'emma@strummy.app',
  teacherName: 'Sarah Chen',
  teacherEmail: 'sarah@strummy.app',
  songCount: 0,
  songStatuses: [],
  notes: null,
  studentLevel,
  studentColor: null,
  teacherColor: null,
});

const renderList = (studentLevel: string | null, isStaff = true) =>
  renderServerTree(
    <LessonsList
      lessons={[lesson(studentLevel)]}
      breakdown={{ total: 1, byStatus: { scheduled: 1 } }}
      activeStatuses={[]}
      activeSort="newest"
      activeYear={undefined}
      flat={false}
      years={[2026]}
      canCreate={isStaff}
      showStudentColumn={isStaff}
      showTeacherColumn={!isStaff}
    />
  );

const desktopRow = () => {
  const link = within(document.querySelector('.hidden.md\\:block') as HTMLElement).getByRole(
    'link',
    { name: /Barre chords/ }
  );
  return link.closest('.ui-row') as HTMLElement;
};

beforeEach(() => {
  __setMockLocale('pl');
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => {
  __setMockLocale('en');
  jest.useRealTimers();
});

describe('LessonsList (pl)', () => {
  it('names the week group in Polish with the date range', async () => {
    await renderList(null);
    expect(screen.getAllByText('Ten tydzień · 7–13 grudnia').length).toBeGreaterThan(0);
  });

  it('shows an overdue lesson to the teacher as "Zaległa" with a confirm link', async () => {
    await renderList(null);
    const row = desktopRow();
    expect(within(row).getByText('Zaległa')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Potwierdź →' })).toHaveAttribute(
      'href',
      '/dashboard/lessons/lesson-1'
    );
  });

  it('shows the student "Czeka na potwierdzenie" and no confirm link', async () => {
    await renderList(null, false);
    const row = desktopRow();
    expect(within(row).getByText('Czeka na potwierdzenie')).toBeInTheDocument();
    expect(within(row).queryByRole('link', { name: 'Potwierdź →' })).not.toBeInTheDocument();
    expect(within(row).getByText('Sarah Chen')).toBeInTheDocument();
  });
});

describe('studentLevelLabel', () => {
  const tUsers = (key: string) => `[${key}]`;

  it('maps stored levels to their message key, ignoring case', () => {
    expect(studentLevelLabel('Advanced', tUsers)).toBe('[skillLevelAdvanced]');
  });

  it('returns undefined when there is no level', () => {
    expect(studentLevelLabel(null, tUsers)).toBeUndefined();
  });
});
