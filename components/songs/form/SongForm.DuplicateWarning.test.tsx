import { screen, waitFor, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { SongFormDuplicateWarning } from './SongForm.DuplicateWarning';

const respondWith = (songs: Array<{ id: string; title: string; author: string }>) => {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ songs }) });
};

const settle = () =>
  act(async () => {
    jest.advanceTimersByTime(600);
  });

describe('SongFormDuplicateWarning', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('stays hidden and does not search while title or author is empty', async () => {
    respondWith([]);
    renderWithIntl(<SongFormDuplicateWarning title="Wonderwall" author="" />);
    await settle();
    expect(global.fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the gold bar with a link when the same title and author exist', async () => {
    respondWith([{ id: 'abc', title: 'Wonderwall', author: 'Oasis' }]);
    renderWithIntl(<SongFormDuplicateWarning title="wonderwall" author="OASIS" />);
    await settle();
    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Wonderwall');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/dashboard/songs/abc');
  });

  it('ignores a search hit with a different author', async () => {
    respondWith([{ id: 'abc', title: 'Wonderwall', author: 'Ryan Adams' }]);
    renderWithIntl(<SongFormDuplicateWarning title="Wonderwall" author="Oasis" />);
    await settle();
    expect(global.fetch).toHaveBeenCalled();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows nothing when the check fails: it is advisory only', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('offline'));
    renderWithIntl(<SongFormDuplicateWarning title="Wonderwall" author="Oasis" />);
    await settle();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
