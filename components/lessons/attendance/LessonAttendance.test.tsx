/** "Did the lesson take place?" on the lesson page: when it asks, what it shows, how an answer is changed. */
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import type { ComponentProps } from 'react';

import { confirmLessonAttendance } from '@/app/actions/lesson-attendance';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';

import { LessonAttendance } from './LessonAttendance';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: mockRefresh }) }));
jest.mock('@/app/actions/lesson-attendance', () => ({ confirmLessonAttendance: jest.fn() }));
const confirm = confirmLessonAttendance as jest.Mock;

const NOW = new Date('2026-12-09T12:00:00Z').getTime();
const block = (props: Partial<ComponentProps<typeof LessonAttendance>> = {}) => (
  <LessonAttendance
    lessonId="lesson-1"
    status="SCHEDULED"
    isAbsenceBillable={false}
    scheduledAt="2026-12-09T11:00:00Z"
    canCount
    renderedAt={NOW}
    {...props}
  />
);
const press = (id: string) => fireEvent.click(screen.getByTestId(id));

beforeEach(() => {
  jest.clearAllMocks();
  confirm.mockResolvedValue({ lessonId: 'lesson-1' });
});

describe('LessonAttendance', () => {
  it('asks about a lesson that has started and saves the first answer', async () => {
    const { rerender } = render(block());
    expect(screen.queryByTestId('attendance-change')).not.toBeInTheDocument();
    press('attendance-held');

    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    expect(confirm).toHaveBeenCalledWith('lesson-1', 'held', undefined);
    rerender(block({ status: 'COMPLETED' }));
    expect(screen.getByTestId('attendance-answer')).toHaveTextContent('Took place');
    expect(screen.queryByTestId('attendance-held')).not.toBeInTheDocument();
    expect(screen.getByTestId('lesson-attendance')).toHaveFocus();
  });

  it.each([
    ['completed', false, 'Took place', 'attendance-held'],
    ['CANCELLED', false, 'Did not take place', 'attendance-not-held'],
    ['CANCELLED', true, 'Did not take place, counted', 'attendance-not-held-billable'],
  ])(
    'shows the answer of a %s lesson (counted: %s) and offers the other two',
    (status, isAbsenceBillable, text, own) => {
      render(block({ status, isAbsenceBillable }));
      expect(screen.getByTestId('attendance-answer')).toHaveTextContent(new RegExp(`^${text}$`));
      press('attendance-change');
      const offered = ['attendance-held', 'attendance-not-held', 'attendance-not-held-billable'];
      for (const id of offered) {
        expect(screen.queryAllByTestId(id)).toHaveLength(id === own ? 0 : 1);
      }
      expect(screen.getByTestId('lesson-attendance')).toHaveFocus();
    }
  );

  it('sends the answer it showed with a correction, then closes the choice', async () => {
    render(block({ status: 'CANCELLED', isAbsenceBillable: true }));
    press('attendance-change');
    press('attendance-not-held');
    await waitFor(() => expect(screen.queryByTestId('attendance-held')).not.toBeInTheDocument());
    expect(confirm).toHaveBeenCalledWith('lesson-1', 'not_held', 'not_held_billable');
  });

  it('leaves the answer as it is on second thoughts', () => {
    render(block({ status: 'COMPLETED' }));
    press('attendance-change');
    press('attendance-keep');
    expect(screen.queryByTestId('attendance-not-held')).not.toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
  });

  it.each([
    ['the server refuses', () => confirm.mockResolvedValue({ error: 'changed' })],
    ['there is no connection', () => confirm.mockRejectedValue(new Error('offline'))],
  ])('says so and keeps the choice open when %s', async (_, arrange) => {
    arrange();
    render(block({ status: 'COMPLETED' }));
    press('attendance-change');
    press('attendance-not-held');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save');
    await waitFor(() => expect(screen.getByTestId('attendance-not-held')).toBeEnabled());
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('cannot pretend to undo an answer that is being saved', async () => {
    let finish = (_: unknown) => {};
    confirm.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(block({ status: 'COMPLETED' }));
    press('attendance-change');
    press('attendance-not-held');
    await waitFor(() => expect(screen.getByTestId('attendance-keep')).toBeDisabled());
    expect(screen.queryByTestId('attendance-change')).not.toBeInTheDocument();
    await act(async () => finish({ lessonId: 'lesson-1' }));
    expect(screen.getByTestId('attendance-change')).toBeEnabled();
  });

  it('says that the collaboration has ended, where trying again would not help', async () => {
    confirm.mockResolvedValue({ error: 'x', hasCollaborationEnded: true });
    render(block());
    press('attendance-held');
    expect(await screen.findByRole('alert')).toHaveTextContent('collaboration');
  });

  it('is named by the question together with the answer', () => {
    render(block({ status: 'COMPLETED' }));
    expect(
      screen.getByRole('region', { name: 'Did the lesson take place? Took place' })
    ).toBeInTheDocument();
  });

  it('appears at once on a page brought back from before the start', async () => {
    render(block({ renderedAt: NOW - 7_200_000 }));
    expect(await screen.findByTestId('attendance-held')).toBeInTheDocument();
  });

  it('who does not run billing sees a counted absence and cannot change it', () => {
    render(block({ status: 'CANCELLED', isAbsenceBillable: true, canCount: false }));
    expect(screen.getByTestId('attendance-answer')).toHaveTextContent('counted');
    expect(screen.queryByTestId('attendance-change')).not.toBeInTheDocument();
  });

  it('an open choice closes when the admin has counted the lesson meanwhile', () => {
    const { rerender } = render(block({ status: 'CANCELLED', canCount: false }));
    press('attendance-change');
    expect(screen.getByTestId('attendance-held')).toBeInTheDocument();
    rerender(block({ status: 'CANCELLED', isAbsenceBillable: true, canCount: false }));
    expect(screen.queryByTestId('attendance-held')).not.toBeInTheDocument();
    expect(screen.getByTestId('attendance-answer')).toHaveTextContent('counted');
  });

  it('who does not run billing is not offered to count a missed lesson', () => {
    render(block({ canCount: false }));
    expect(screen.getByTestId('attendance-not-held')).toBeInTheDocument();
    expect(screen.queryByTestId('attendance-not-held-billable')).not.toBeInTheDocument();
  });

  it('is not there before the lesson, and appears on a page left open past the start', () => {
    jest.useFakeTimers({ now: NOW });
    try {
      render(block({ scheduledAt: '2026-12-09T12:01:00Z' }));
      expect(screen.queryByTestId('lesson-attendance')).not.toBeInTheDocument();
      act(() => jest.advanceTimersByTime(90_000));
      expect(screen.getByTestId('attendance-held')).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });
});
