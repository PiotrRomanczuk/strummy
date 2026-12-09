/**
 * Component tests: the confirmation bar of the missing-links queue.
 * The row leaves the list after a save, so the message has to outlive the row's own form.
 */
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { NextIntlClientProvider } from 'next-intl';

import plMessages from '@/messages/pl.json';

import { SongLinkFeedbackBar, SongLinkFeedbackProvider } from './SongLinkFeedback';
import { SongLinkForm } from './SongLinkForm';

jest.mock('@/app/actions/song-links', () => ({
  saveSongYoutubeLink: jest.fn(),
  markSongWithoutRecording: jest.fn(),
  undoSongLinkChange: jest.fn(),
}));

import {
  markSongWithoutRecording,
  saveSongYoutubeLink,
  undoSongLinkChange,
} from '@/app/actions/song-links';

const UNDO = {
  songId: '00000000-1111-4000-a000-000000000001',
  field: 'category',
  expected: 'Ćwiczenia',
  restore: null,
};

const SONG_ID = '00000000-1111-4000-a000-000000000001';

const setup = () => {
  render(
    <NextIntlClientProvider locale="pl" messages={plMessages} timeZone="Europe/Warsaw">
      <SongLinkFeedbackProvider>
        <SongLinkFeedbackBar />
        <SongLinkForm songId={SONG_ID} songTitle="Gama C-dur" />
      </SongLinkFeedbackProvider>
    </NextIntlClientProvider>
  );
  return userEvent.setup();
};

beforeEach(() => {
  (saveSongYoutubeLink as jest.Mock).mockReset().mockResolvedValue({ success: true });
  (markSongWithoutRecording as jest.Mock)
    .mockReset()
    .mockResolvedValue({ success: true, undo: UNDO });
  (undoSongLinkChange as jest.Mock).mockReset().mockResolvedValue({ success: true });
});

describe('song link confirmation', () => {
  it('says nothing before any action', () => {
    setup();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('confirms a saved link by song title', async () => {
    const user = setup();
    await user.type(screen.getByRole('textbox'), 'https://youtu.be/6pYMZKVZ9Ws');
    await user.click(screen.getByRole('button', { name: 'Zapisz link' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Zapisano link dla „Gama C-dur”.');
  });

  it('names the category an entry was filed under', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'To ćwiczenie' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      '„Gama C-dur” trafiła do kategorii Ćwiczenia.'
    );
  });

  it('takes the change back with the undo the action returned, then clears the bar', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'To ćwiczenie' }));
    await user.click(await screen.findByRole('button', { name: 'Cofnij' }));

    await waitFor(() => expect(undoSongLinkChange).toHaveBeenCalledWith(UNDO));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  });

  it('says so when the undo is refused and keeps the bar', async () => {
    (undoSongLinkChange as jest.Mock).mockResolvedValue({
      success: false,
      error: 'linkSaveFailed',
    });
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'To ćwiczenie' }));
    await user.click(await screen.findByRole('button', { name: 'Cofnij' }));

    expect(await screen.findByText(/Nie udało się cofnąć/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('shows no confirmation when the save is refused, only the error', async () => {
    (saveSongYoutubeLink as jest.Mock).mockResolvedValue({
      success: false,
      error: 'linkSaveFailed',
    });
    const user = setup();
    await user.type(screen.getByRole('textbox'), 'https://youtu.be/6pYMZKVZ9Ws');
    await user.click(screen.getByRole('button', { name: 'Zapisz link' }));

    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent('Nie udało się zapisać. Spróbuj ponownie.');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
