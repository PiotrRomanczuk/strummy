import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { updateSongAction } from '@/app/actions/song-edit';
import { SongEditForm } from './SongEditForm';

jest.mock('@/app/actions/song-edit', () => ({
  // An action state, as the real action returns: a click that submits must not leave it undefined.
  updateSongAction: jest.fn(async () => ({})),
}));

jest.mock('../form/spotify/SongForm.SpotifyAccelerator', () => ({
  SongFormSpotifyAccelerator: ({
    onAutoFill,
  }: {
    onAutoFill: (fill: Record<string, unknown>) => void;
  }) => (
    <button
      data-testid="mock-autofill"
      onClick={() =>
        onAutoFill({
          title: 'Auto Title',
          author: 'Auto Author',
          spotifyLinkUrl: 'https://open.spotify.com/track/123',
          coverImageUrl: 'https://img.co/123',
          durationMs: 120000,
          releaseYear: 1999,
          key: 'Bm',
          tempo: 140,
          timeSignature: 4,
        })
      }
    >
      Mock AutoFill
    </button>
  ),
}));

const song = {
  id: 's1',
  title: 'Wonderwall',
  author: 'Oasis',
  level: 'intermediate',
  key: 'Em',
  capo_fret: 2,
  tempo: 87,
  chords: 'Em7 G Dsus4 A7sus4 Cadd9',
  lyrics_with_chords: '[Em7]Today is [G]gonna be the day',
};

describe('SongEditForm', () => {
  beforeEach(() => {
    jest.mocked(updateSongAction).mockClear();
  });

  it('pre-fills every field from the song prop', () => {
    renderWithIntl(<SongEditForm song={song} />);
    // Header: "← Songs" back link and "Edit *song*.", with no draft button.
    expect(screen.getByRole('heading', { name: /^Edit\s+song\s*\.$/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Songs' })).toHaveAttribute(
      'href',
      '/dashboard/songs'
    );
    for (const cancel of screen.getAllByRole('link', { name: 'Cancel' })) {
      expect(cancel).toHaveAttribute('href', '/dashboard/songs/s1');
    }
    expect(screen.queryByRole('button', { name: 'Save draft' })).not.toBeInTheDocument();
    expect(screen.getByDisplayValue('Wonderwall')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Oasis')).toBeInTheDocument();
    expect(screen.getByDisplayValue('2')).toBeInTheDocument();
    expect(screen.getByDisplayValue('87')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Em7 G Dsus4 A7sus4 Cadd9')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
  });

  it('pre-fills the teaching notes, now shared with the create form', () => {
    renderWithIntl(<SongEditForm song={{ ...song, notes: 'Mind the Cadd9 voicing' }} />);
    expect(document.querySelector('textarea[name="notes"]')).toHaveValue('Mind the Cadd9 voicing');
  });

  it('updates the live preview as title/author/level/key change', () => {
    renderWithIntl(<SongEditForm song={song} />);
    fireEvent.change(screen.getByDisplayValue('Wonderwall'), {
      target: { value: 'Wonderwall (Acoustic)' },
    });
    expect(screen.getByText('Wonderwall (Acoustic)')).toBeInTheDocument();
  });

  it('submits the hidden song id alongside the form action', () => {
    renderWithIntl(<SongEditForm song={song} />);
    expect(document.querySelector('input[type="hidden"][name="id"]')).toHaveValue('s1');
  });

  it('a published song saves as published and offers no draft button', () => {
    renderWithIntl(<SongEditForm song={song} />);
    expect(document.querySelector('input[type="hidden"][name="is_draft"]')).toHaveValue('false');
    expect(screen.queryByRole('button', { name: 'Save draft' })).not.toBeInTheDocument();
    expect(screen.getByTestId('song-save')).toHaveTextContent('Save changes');
  });

  it('keeps a key with a flat, which only imported songs used to have', async () => {
    renderWithIntl(<SongEditForm song={{ ...song, key: 'Bb' }} />);
    fireEvent.click(screen.getByTestId('song-save'));
    await waitFor(() => expect(updateSongAction).toHaveBeenCalled());
    const [, formData] = jest.mocked(updateSongAction).mock.calls[0];
    expect((formData as FormData).get('key')).toBe('Bb');
  });

  describe('a draft', () => {
    const sent = () =>
      jest
        .mocked(updateSongAction)
        .mock.calls.map(([, formData]) => (formData as FormData).get('is_draft'));
    const draft = { ...song, is_draft: true };

    it('starts as a draft and offers Publish, Save draft and the phone Draft button', () => {
      renderWithIntl(<SongEditForm song={draft} />);
      expect(document.querySelector('input[type="hidden"][name="is_draft"]')).toHaveValue('true');
      expect(screen.getByTestId('song-save')).toHaveTextContent('Publish');
      expect(screen.getByRole('button', { name: 'Draft' })).toBeInTheDocument();
    });

    it('names the phone wizard\'s last button "Publish", because that is what it does', () => {
      renderWithIntl(<SongEditForm song={draft} />);
      for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: /Next/ }));
      expect(screen.getByTestId('song-save-mobile')).toHaveTextContent('Publish');
    });

    it('is published by the main button', async () => {
      renderWithIntl(<SongEditForm song={draft} />);
      fireEvent.click(screen.getByTestId('song-save'));
      await waitFor(() => expect(sent()).toEqual(['false']));
    });

    it('stays a draft with "Save draft"', async () => {
      renderWithIntl(<SongEditForm song={draft} />);
      fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
      await waitFor(() => expect(sent()).toEqual(['true']));
    });
  });

  it('applies auto-fill data from Spotify search', () => {
    renderWithIntl(<SongEditForm song={song} />);
    fireEvent.click(screen.getByTestId('mock-autofill'));
    expect(screen.getByDisplayValue('Auto Title')).toBeInTheDocument();
    expect(screen.getByDisplayValue('Auto Author')).toBeInTheDocument();
    expect(screen.getByDisplayValue('1999')).toBeInTheDocument(); // Release year
    expect(screen.getByDisplayValue('140')).toBeInTheDocument(); // Tempo
  });

  describe('phone wizard', () => {
    it('starts on step 1 of 4 with the edit label and no draft button', () => {
      renderWithIntl(<SongEditForm song={song} />);
      expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
      expect(screen.getByText('Edit song')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Draft' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: '← Back' })).toBeDisabled();
    });

    it('walks to step 4 and ends on a Save changes submit button', () => {
      renderWithIntl(<SongEditForm song={song} />);
      for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole('button', { name: /Next/ }));
      expect(screen.getByText('Step 4 of 4')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Next/ })).not.toBeInTheDocument();
      expect(screen.getByTestId('song-save-mobile')).toHaveAttribute('type', 'submit');
      expect(screen.getByTestId('song-save-mobile')).toHaveTextContent('Save changes');
    });
  });
});
