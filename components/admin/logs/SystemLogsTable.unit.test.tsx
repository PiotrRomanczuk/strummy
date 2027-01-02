import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';
import type { SystemLogRow } from '@/lib/services/system-logs-queries';

import { SystemLogsTable } from './SystemLogsTable';

const replace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/dashboard/logs',
}));

const makeRow = (
  level: SystemLogRow['level'],
  extra: Partial<SystemLogRow> = {}
): SystemLogRow => ({
  id: `id-${level}`,
  occurredAt: '2026-12-06T17:02:11.000Z',
  level,
  prefix: 'cron:lesson-reminders',
  message: `message ${level}`,
  requestId: null,
  profileId: null,
  context: null,
  error: null,
  ...extra,
});

const renderTable = (rows: SystemLogRow[], filters = {}) =>
  render(
    <NextIntlClientProvider locale="pl" messages={plMessages}>
      <SystemLogsTable rows={rows} filters={filters} />
    </NextIntlClientProvider>
  );

describe('SystemLogsTable', () => {
  it('labels each entry with its own level in Polish', () => {
    renderTable([makeRow('debug'), makeRow('info'), makeRow('warn'), makeRow('error')]);
    for (const [level, label] of [
      ['debug', 'Debug'],
      ['info', 'Info'],
      ['warn', 'Ostrzeżenie'],
      ['error', 'Błąd'],
    ]) {
      // Each entry prints its level twice: the phone row and the table cell.
      const entry = within(screen.getByTestId(`system-log-id-${level}`));
      expect(entry.getAllByText(label)).toHaveLength(2);
    }
    expect(screen.getByText('4 wpisy, od najnowszych')).toBeInTheDocument();
  });

  it('expands details with context and error and copies what is visible', async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderTable([
      makeRow('error', {
        requestId: 'req_1',
        context: { attempt: 2 },
        error: { type: 'SmtpError', message: 'timeout' },
      }),
    ]);
    expect(screen.queryByText('Kontekst')).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: /Szczegóły/ })[0]);
    expect(screen.getByText('Kontekst')).toBeInTheDocument();
    expect(screen.getByText(/SmtpError: timeout/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Kopiuj' }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('requestId: req_1'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Skopiowano' })).toBeInTheDocument()
    );
  });

  it('has no details button for an entry without details', () => {
    renderTable([makeRow('debug')]);
    expect(screen.queryByRole('button', { name: /Szczegóły/ })).not.toBeInTheDocument();
  });

  it('shows the empty state and no clear button without filters', () => {
    renderTable([]);
    expect(screen.getByText('Brak wpisów w dziennikach.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wyczyść' })).not.toBeInTheDocument();
  });

  it('shows the filtered empty state with a working clear button', () => {
    renderTable([], { level: 'error', prefix: 'cron:' });
    expect(screen.getByText(/Żaden wpis nie pasuje/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Wyczyść' }));
    expect(replace).toHaveBeenCalledWith('/dashboard/logs');
  });

  it('writes the level to the URL immediately', () => {
    renderTable([makeRow('info')]);
    fireEvent.click(screen.getByRole('button', { name: 'Błąd' }));
    expect(replace).toHaveBeenCalledWith('/dashboard/logs?level=error');
  });
});
