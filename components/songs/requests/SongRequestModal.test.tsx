import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { submitSongRequest } from '@/app/actions/song-requests';

import { SongRequestModal } from './SongRequestModal';

jest.mock('@/app/actions/song-requests', () => ({ submitSongRequest: jest.fn() }));
jest.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => true }));

const submit = submitSongRequest as jest.Mock;

const open = () => renderWithIntl(<SongRequestModal open onOpenChange={jest.fn()} />);

describe('SongRequestModal', () => {
  beforeEach(() => submit.mockReset());

  it('asks for a title and does not call the action without one', async () => {
    const user = userEvent.setup();
    open();
    await user.click(screen.getByRole('button', { name: /submit request/i }));
    expect(await screen.findByText('Enter a song title (up to 200 characters).')).toBeVisible();
    expect(submit).not.toHaveBeenCalled();
  });

  it('rejects a malformed link with a translated message', async () => {
    const user = userEvent.setup();
    open();
    await user.type(screen.getByLabelText(/song title/i), 'Zombie');
    await user.type(screen.getByLabelText(/link/i), 'not a link');
    await user.click(screen.getByRole('button', { name: /submit request/i }));
    expect(await screen.findByText('Enter a valid link, e.g. https://…')).toBeVisible();
    expect(submit).not.toHaveBeenCalled();
  });

  it('shows the success message after a sent request', async () => {
    const user = userEvent.setup();
    submit.mockResolvedValue({ success: true });
    open();
    await user.type(screen.getByLabelText(/song title/i), 'Zombie');
    await user.click(screen.getByRole('button', { name: /submit request/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Request sent.'));
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ title: 'Zombie' }));
  });

  it('shows a fixed error, not the server text, when sending fails', async () => {
    const user = userEvent.setup();
    submit.mockResolvedValue({ success: false, error: 'PGRST301 raw database error' });
    open();
    await user.type(screen.getByLabelText(/song title/i), 'Zombie');
    await user.click(screen.getByRole('button', { name: /submit request/i }));
    expect(await screen.findByText('Could not send the request. Try again.')).toBeVisible();
    expect(screen.queryByText(/PGRST301/)).not.toBeInTheDocument();
  });

  it('offers an empty form again after a sent request is closed', async () => {
    const user = userEvent.setup();
    submit.mockResolvedValue({ success: true });
    open();
    await user.type(screen.getByLabelText(/song title/i), 'Zombie');
    await user.click(screen.getByRole('button', { name: /submit request/i }));
    await screen.findByRole('status');
    const closers = screen.getAllByRole('button', { name: 'Close' });
    await user.click(closers.find((button) => button.textContent === 'Close') ?? closers[0]);
    expect(screen.getByLabelText(/song title/i)).toHaveValue('');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
