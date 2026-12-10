import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import messages from '@/messages/pl.json';
import { ImportLogs } from './ImportLogs';
import { countByFilter, filterLogs, sourceKey, statusKey, statusTone } from './import-logs.helpers';
import type { AppleShortcutSongImportLog } from './import-logs.types';

const refresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
  useSearchParams: () => new URLSearchParams(),
}));

const log = (over: Partial<AppleShortcutSongImportLog>): AppleShortcutSongImportLog => ({
  id: 'x',
  user_id: null,
  spotify_url: null,
  spotify_track_id: null,
  song_title: null,
  song_artist: null,
  song_id: null,
  status: 'success',
  error_message: null,
  http_status: null,
  source: 'shortcut',
  created_at: '2026-12-06T16:40:00Z',
  ...over,
});

const LOGS = [
  log({ id: '1', song_title: 'Wonderwall', song_artist: 'Oasis', song_id: 's1' }),
  log({ id: '2', status: 'duplicate', song_title: 'Creep', error_message: 'Utwór już jest' }),
  log({ id: '3', status: 'error', source: 'api', error_message: 'Zły link', http_status: 400 }),
];

const renderLogs = (props: { logs: AppleShortcutSongImportLog[]; hasError?: boolean }) =>
  render(
    <NextIntlClientProvider locale="pl" messages={messages}>
      <ImportLogs hasError={false} {...props} />
    </NextIntlClientProvider>
  );

describe('import-logs helpers', () => {
  it('maps statuses and sources to keys and tones', () => {
    expect(statusKey('success')).toBe('success');
    expect(statusKey('weird')).toBeNull();
    expect(sourceKey('debug-page')).toBe('debug-page');
    expect(sourceKey('weird')).toBeNull();
    expect(statusTone('success')).toBe('ok');
    expect(statusTone('error')).toBe('danger');
    expect(statusTone('weird')).toBe('neutral');
  });

  it('filters and counts by status', () => {
    expect(countByFilter(LOGS)).toEqual({ all: 3, success: 1, duplicate: 1, error: 1 });
    expect(filterLogs(LOGS, 'error').map((l) => l.id)).toEqual(['3']);
    expect(filterLogs(LOGS, 'all')).toHaveLength(3);
  });
});

describe('ImportLogs', () => {
  it('shows a query error with retry, not an empty table', () => {
    renderLogs({ logs: [], hasError: true });
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się wczytać');
    fireEvent.click(screen.getByRole('button', { name: 'Ponów' }));
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows the empty state without rows', () => {
    renderLogs({ logs: [] });
    expect(screen.getByText('Nie było jeszcze żadnego importu.')).toBeInTheDocument();
  });

  it('renders Polish labels, a song link and the HTTP code of an error', () => {
    renderLogs({ logs: LOGS });
    expect(screen.getAllByText('Dodano').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Wonderwall' })[0]).toHaveAttribute(
      'href',
      '/dashboard/songs/s1'
    );
    expect(screen.getAllByText('(400)').length).toBeGreaterThan(0);
    expect(screen.getAllByText('API').length).toBeGreaterThan(0);
  });

  it('filters by status on the client', () => {
    renderLogs({ logs: LOGS });
    fireEvent.click(screen.getByRole('button', { name: 'Błędy (1)' }));
    expect(screen.queryAllByText('Creep')).toHaveLength(0);
    expect(screen.getAllByText('Zły link', { exact: false }).length).toBeGreaterThan(0);
  });

  it('says so when a filter matches nothing', () => {
    renderLogs({ logs: [LOGS[0]] });
    fireEvent.click(screen.getByRole('button', { name: 'Błędy (0)' }));
    expect(screen.getByText('Brak wpisów o tym statusie.')).toBeInTheDocument();
  });
});
