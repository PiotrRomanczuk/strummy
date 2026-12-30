/** "Odbyte lekcje" (design v2 1a/1b): rows, answer buttons, error under the row, summary, empty state. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { confirmLessonAttendance } from '@/app/actions/lesson-attendance';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { LessonRow } from '@/lib/services/lessons-queries';
import { isModuleEnabled } from '@/lib/config/modules';
import { AttendanceReview } from './AttendanceReview';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
jest.mock('@/lib/config/modules', () => ({
  ...jest.requireActual('@/lib/config/modules'),
  isModuleEnabled: jest.fn(() => true),
}));
jest.mock('@/app/actions/lesson-attendance', () => ({ confirmLessonAttendance: jest.fn() }));

const NOW = new Date('2026-12-09T12:00:00');
const MONTH = new Date('2026-12-01T00:00:00');

const lesson = (id: string, studentId: string, name: string, status = 'scheduled'): LessonRow =>
  ({
    id,
    scheduledAt: '2026-12-07T18:00:00',
    status,
    studentId,
    studentName: name,
    studentEmail: null,
  }) as LessonRow;

const render = (lessons: LessonRow[]) =>
  renderServerTree(<AttendanceReview lessons={lessons} month={MONTH} now={NOW} />);

beforeEach(() => jest.clearAllMocks());

describe('AttendanceReview', () => {
  it('lists past unconfirmed lessons with both answers and a per-student summary', async () => {
    await render([
      lesson('a', 's1', 'Anna Kowalska'),
      lesson('b', 's2', 'Marek Nowak', 'completed'),
    ]);
    const rows = screen.getAllByTestId('attendance-awaiting-row');
    expect(rows).toHaveLength(1);
    expect(within(rows[0]).getByText('Anna Kowalska')).toBeInTheDocument();
    expect(within(rows[0]).getByTestId('attendance-held')).toHaveTextContent('Took place');
    expect(within(rows[0]).getByTestId('attendance-not-held')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Anna Kowalska' })).toHaveAttribute(
      'href',
      '/dashboard/users/s1'
    );
    expect(screen.getByRole('link', { name: 'Marek Nowak' })).toHaveAttribute(
      'href',
      '/dashboard/users/s2'
    );
  });

  it('shows the all-confirmed state when nothing is waiting', async () => {
    await render([lesson('b', 's2', 'Marek Nowak', 'completed')]);
    expect(screen.queryByTestId('attendance-awaiting-row')).not.toBeInTheDocument();
    expect(screen.getByText(/Every past lesson this month is confirmed/i)).toBeInTheDocument();
  });

  it('records the answer and refreshes', async () => {
    (confirmLessonAttendance as jest.Mock).mockResolvedValue({ success: true });
    await render([lesson('a', 's1', 'Anna Kowalska')]);
    fireEvent.click(screen.getByTestId('attendance-held'));
    await waitFor(() =>
      expect(confirmLessonAttendance).toHaveBeenCalledWith('a', 'held', undefined)
    );
    await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
  });

  it('offers to count a missed lesson, only when lessons are paid for in Strummy', async () => {
    (confirmLessonAttendance as jest.Mock).mockResolvedValue({ lessonId: 'a' });
    const { unmount } = await render([lesson('a', 's1', 'Anna Kowalska')]);
    fireEvent.click(screen.getByRole('button', { name: 'Did not take place, count it' }));
    await waitFor(() =>
      expect(confirmLessonAttendance).toHaveBeenCalledWith('a', 'not_held_billable', undefined)
    );
    unmount();

    (isModuleEnabled as jest.Mock).mockReturnValueOnce(false);
    await render([lesson('a', 's1', 'Anna Kowalska')]);
    expect(screen.queryByTestId('attendance-not-held-billable')).not.toBeInTheDocument();
  });

  it('shows the error under the row when saving fails', async () => {
    (confirmLessonAttendance as jest.Mock).mockResolvedValue({ error: 'x' });
    await render([lesson('a', 's1', 'Anna Kowalska')]);
    fireEvent.click(screen.getByTestId('attendance-not-held'));
    const row = screen.getByTestId('attendance-awaiting-row');
    expect(await within(row).findByRole('alert')).toBeInTheDocument();
    expect(mockRefresh).not.toHaveBeenCalled();
  });
});
