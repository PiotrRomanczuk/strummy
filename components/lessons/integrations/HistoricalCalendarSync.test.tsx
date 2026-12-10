/** History import (design v2 1b): default start date, progress bar, result and error states. */
import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { defaultImportStart } from './calendar-import.helpers';
import { HistoricalCalendarSync } from './HistoricalCalendarSync';

const mockStart = jest.fn();
const hookState = {
  isRunning: false,
  progress: null as null | Record<string, unknown>,
  results: null as null | Record<string, number>,
  error: null as null | string,
};
jest.mock('../hooks/useCalendarBulkSync', () => ({
  useCalendarBulkSync: () => ({ ...hookState, startSync: mockStart, cancelSync: jest.fn() }),
}));

beforeEach(() => {
  mockStart.mockClear();
  Object.assign(hookState, { isRunning: false, progress: null, results: null, error: null });
});

const dateInputs = () =>
  Array.from(document.querySelectorAll<HTMLInputElement>('input[type=date]'));

describe('HistoricalCalendarSync', () => {
  it('starts at the beginning of the school year, not at a fixed 2024-01-01', () => {
    renderWithIntl(<HistoricalCalendarSync />);
    const [from] = dateInputs();
    expect(from.value).toBe(defaultImportStart(new Date()));
    expect(from.value).not.toBe('2024-01-01');
  });

  it('starts the import with the chosen range', () => {
    renderWithIntl(<HistoricalCalendarSync />);
    const [from, to] = dateInputs();
    fireEvent.change(from, { target: { value: '2026-09-01' } });
    fireEvent.change(to, { target: { value: '2026-12-08' } });
    fireEvent.click(screen.getByRole('button', { name: 'Import Historical Lessons' }));
    expect(mockStart).toHaveBeenCalledWith('2026-09-01', '2026-12-08');
  });

  it('shows progress while running', () => {
    Object.assign(hookState, {
      isRunning: true,
      progress: { currentMonth: '2026-10', monthIndex: 2, totalMonths: 4 },
    });
    renderWithIntl(<HistoricalCalendarSync />);
    expect(screen.getByTestId('historical-sync-progress')).toHaveTextContent('Month 2 of 4');
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('shows the result and the error', () => {
    Object.assign(hookState, { results: { imported: 46, skipped: 4, errors: 0, total: 50 } });
    const { unmount } = renderWithIntl(<HistoricalCalendarSync />);
    expect(screen.getByRole('status')).toHaveTextContent('Imported 46 lessons. Skipped 4');
    unmount();
    Object.assign(hookState, { results: null, error: 'Boom' });
    renderWithIntl(<HistoricalCalendarSync />);
    expect(screen.getByRole('alert')).toHaveTextContent('Boom');
  });
});
