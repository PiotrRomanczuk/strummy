/** Sync conflicts (design v2 2a/2b): differences, resolving, error under the buttons, empty state. */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { resolveConflict } from '@/app/actions/calendar-conflicts';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { ConflictList } from './ConflictList';
import { formatConflictDate } from './conflict-format.helpers';

jest.mock('@/app/actions/calendar-conflicts', () => ({ resolveConflict: jest.fn() }));

const conflict = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  lesson_id: `l-${id}`,
  created_at: '2026-12-06T08:14:00.000Z',
  conflict_data: {
    remote_title: 'Nothing Else Matters',
    remote_scheduled_at: '2026-12-08T17:00:00.000Z',
    remote_notes: undefined,
  },
  lesson: {
    title: 'Nothing Else Matters',
    scheduled_at: '2026-12-08T16:00:00.000Z',
    notes: 'Zmiana Em→C',
    updated_at: '2026-12-06T08:00:00.000Z',
  },
  ...over,
});

beforeEach(() => jest.clearAllMocks());

describe('ConflictList', () => {
  it('highlights only the rows that differ and shows empty values as "(empty)"', () => {
    renderWithIntl(<ConflictList conflicts={[conflict('a')]} />);
    const rows = screen.getAllByTestId('conflict-diff-row');
    expect(rows.map((r) => r.getAttribute('data-differs'))).toEqual(['false', 'true', 'true']);
    expect(within(rows[2]).getByText('(empty)')).toBeInTheDocument();
    expect(screen.getByText('1 pending')).toBeInTheDocument();
  });

  it('formats dates in Polish whatever the browser locale', () => {
    expect(formatConflictDate('2026-12-08T16:00:00.000Z')).toBe('wt 8 gru, 17:00');
  });

  it('resolves a conflict and greys the card out with the result', async () => {
    (resolveConflict as jest.Mock).mockResolvedValue({ success: true });
    renderWithIntl(<ConflictList conflicts={[conflict('a')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Use Google version' }));
    await waitFor(() => expect(resolveConflict).toHaveBeenCalledWith('a', 'use_remote'));
    expect(await screen.findByText('Resolved — kept Google version')).toBeInTheDocument();
    expect(screen.getByText('0 pending')).toBeInTheDocument();
    expect(screen.getByText('1 resolved this session')).toBeInTheDocument();
  });

  it('shows a fixed error under the buttons and keeps the card open', async () => {
    (resolveConflict as jest.Mock).mockResolvedValue({ success: false, error: 'raw db text' });
    renderWithIntl(<ConflictList conflicts={[conflict('a')]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Keep Strummy version' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to resolve conflict');
    expect(screen.queryByText('raw db text')).not.toBeInTheDocument();
    expect(screen.getByTestId('conflict-card')).toBeInTheDocument();
  });

  it('shows "No conflicts" with a way back when the list is empty', () => {
    renderWithIntl(<ConflictList conflicts={[]} />);
    expect(screen.getByText('No conflicts')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Calendar' })).toHaveAttribute(
      'href',
      '/dashboard/calendar'
    );
  });
});
