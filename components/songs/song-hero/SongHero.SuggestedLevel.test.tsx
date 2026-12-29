/**
 * The "level from the recording" hint (OpenProject #2420): staff only, only when `songs.level` is empty,
 * and gone when the song has no analysis.
 */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { Song } from '@/components/songs/types';

import { SongHero } from './SongHero';

jest.mock('@/lib/config/features', () => ({
  ...jest.requireActual('@/lib/config/features'),
  SHOW_SONG_EXTRAS: true,
}));

const mockMetrics = jest.fn();
jest.mock('@/lib/services/song-difficulty-queries', () => ({
  getSongDifficultyMetrics: (...args: unknown[]) => mockMetrics(...args),
}));

const EASY = {
  barreShare: 0,
  chordChangesPerBar: 0.5,
  strumOffBeat: 0.4,
  strumSixteenths: 0.05,
  chordCount: 4,
};

const SONG = { id: 'song-abc', title: 'Wonderwall', level: null } as unknown as Song;

describe('SongHero — level from the recording', () => {
  beforeEach(() => mockMetrics.mockReset());

  it('shows the suggested level to staff when the song has no level', async () => {
    mockMetrics.mockResolvedValue(EASY);
    await renderServerTree(<SongHero song={SONG} chordTokens={[]} canEdit />);
    expect(screen.getByTestId('song-suggested-level')).toHaveTextContent(
      'Level from the recording: Beginner'
    );
    expect(mockMetrics).toHaveBeenCalledWith('song-abc');
  });

  it('shows nothing to students and does not fetch', async () => {
    await renderServerTree(<SongHero song={SONG} chordTokens={[]} />);
    expect(screen.queryByTestId('song-suggested-level')).not.toBeInTheDocument();
    expect(mockMetrics).not.toHaveBeenCalled();
  });

  it('keeps the set level and does not fetch when the song has one', async () => {
    await renderServerTree(
      <SongHero song={{ ...SONG, level: 'advanced' } as Song} chordTokens={[]} canEdit />
    );
    expect(screen.queryByTestId('song-suggested-level')).not.toBeInTheDocument();
    expect(mockMetrics).not.toHaveBeenCalled();
  });

  it('shows nothing when the song has no analysis', async () => {
    mockMetrics.mockResolvedValue(null);
    await renderServerTree(<SongHero song={SONG} chordTokens={[]} canEdit />);
    expect(screen.queryByTestId('song-suggested-level')).not.toBeInTheDocument();
  });
});
