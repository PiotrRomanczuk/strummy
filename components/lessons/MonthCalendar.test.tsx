/** Month grid (design v2 1a/1c/1d): chip by role, chip limit, status dots, today, bar, empty month. */
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { LessonRow } from '@/lib/services/lessons-queries';
import { MonthCalendar } from './MonthCalendar';

const NOW = new Date('2026-12-08T12:00:00');
const MONTH = new Date('2026-12-01T00:00:00');

const lesson = (id: string, at: string, over: Partial<LessonRow> = {}): LessonRow => ({
  id,
  lessonNumber: 1,
  scheduledAt: at,
  status: 'scheduled',
  title: 'Nothing Else Matters',
  durationMinutes: 45,
  teacherId: 't',
  studentId: 's',
  studentName: 'Anna Kowalska',
  studentEmail: 'anna@example.com',
  teacherName: null,
  teacherEmail: null,
  songCount: 0,
  songStatuses: [],
  notes: null,
  studentLevel: null,
  studentColor: null,
  teacherColor: null,
  ...over,
});

const render = (lessons: LessonRow[], showStudent = true) =>
  renderServerTree(
    <MonthCalendar lessons={lessons} month={MONTH} now={NOW} showStudent={showStudent} />
  );

describe('MonthCalendar', () => {
  // English uses the lessons list's clock, "3:00p" (#3749).
  it('shows time and student name to staff, the title to a student', async () => {
    const l = lesson('a', '2026-12-09T15:00:00');
    await render([l]);
    expect(screen.getByTestId('calendar-chip')).toHaveTextContent('3:00p Anna Kowalska');
    document.body.innerHTML = '';
    await render([l], false);
    expect(screen.getByTestId('calendar-chip')).toHaveTextContent('3:00p Nothing Else Matters');
  });

  it('shows three chips a day and "+N more"', async () => {
    const day = ['16', '17', '18', '19'].map((h) => lesson(`l${h}`, `2026-12-10T${h}:00:00`));
    await render(day);
    expect(screen.getAllByTestId('calendar-chip')).toHaveLength(3);
    expect(screen.getByText('+1 more')).toBeInTheDocument();
  });

  it('draws status dots from tokens, hollow for a past unconfirmed lesson, strikes cancelled', async () => {
    await render([
      lesson('done', '2026-12-02T15:00:00', { status: 'completed' }),
      lesson('open', '2026-12-07T18:00:00'),
      lesson('gone', '2026-12-03T17:00:00', { status: 'cancelled' }),
    ]);
    const chips = screen.getAllByTestId('calendar-chip');
    const dot = (i: number) => within(chips[i]).getByTestId('calendar-dot');
    expect(dot(0).className).toContain('--success');
    expect(chips[1].className).toContain('line-through');
    expect(dot(2).className).toContain('ring-');
    expect(document.body.innerHTML).not.toMatch(/(blue|amber|emerald)-\d00/);
  });

  it('marks today and caps phone dots at four', async () => {
    const day = ['10', '11', '12', '13', '14'].map((h) => lesson(`l${h}`, `2026-12-08T${h}:00:00`));
    await render(day);
    const today = screen.getByTestId('calendar-today');
    expect(today).toHaveTextContent('8');
    expect(within(today).getAllByTestId('calendar-dot')).toHaveLength(4 + 3);
  });

  it('shows the "to confirm" bar to staff only', async () => {
    const l = lesson('open', '2026-12-07T18:00:00');
    await render([l]);
    expect(screen.getByTestId('calendar-awaiting-bar')).toHaveTextContent('1 lesson to confirm');
    document.body.innerHTML = '';
    await render([l], false);
    expect(screen.queryByTestId('calendar-awaiting-bar')).not.toBeInTheDocument();
  });

  it('shows the empty state with a CTA for staff, without it for a student', async () => {
    await render([]);
    expect(screen.getByText('No lessons this month.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New lesson' })).toHaveAttribute(
      'href',
      '/dashboard/lessons/new'
    );
    document.body.innerHTML = '';
    await render([], false);
    expect(screen.queryByRole('link', { name: 'New lesson' })).not.toBeInTheDocument();
  });

  it('groups the phone agenda by day and labels today', async () => {
    await render([
      lesson('a', '2026-12-08T16:00:00', { status: 'in_progress' }),
      lesson('b', '2026-12-09T15:00:00'),
    ]);
    const agenda = screen.getByTestId('calendar-agenda');
    expect(within(agenda).getAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(within(agenda).getByText(/^Today ·/)).toBeInTheDocument();
    expect(within(agenda).getByText('In progress')).toBeInTheDocument();
  });
});
