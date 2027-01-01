/**
 * The song library: a student gets a plain list (title, author · key · level,
 * and the want-to-learn control); a teacher keeps the table with its headers.
 * Design v2 "Utwory", student desktop.
 */
import { screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { SongsList } from './SongsList';
import type { Song } from './types';

jest.mock('@/app/actions/repertoire', () => ({
  addSongToMyRepertoireAction: jest.fn(),
  removeSongFromMyRepertoireAction: jest.fn(),
}));
jest.mock('@/app/actions/song-requests', () => ({ submitSongRequest: jest.fn() }));
jest.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => true }));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/lib/services/song-detail-queries', () => ({
  getSongsLearnerSummaries: jest.fn().mockResolvedValue({}),
}));

const song = (over: Partial<Song>): Song =>
  ({
    id: 'id',
    title: 'Song',
    author: null,
    key: null,
    level: null,
    category: null,
    release_year: null,
    cover_image_url: null,
    created_at: '2026-01-01T00:00:00Z',
    ...over,
  }) as Song;

const SONGS = [
  song({ id: 's1', title: 'Wonderwall', author: 'Oasis', key: 'Em', level: 'beginner' }),
  song({ id: 's2', title: 'Hallelujah', author: 'Leonard Cohen', key: 'C', level: 'beginner' }),
];

const list = async (isStudent: boolean) =>
  renderServerTree(
    await SongsList({
      songs: SONGS,
      total: 2,
      page: 1,
      totalPages: 1,
      breakdown: { starter: 0, beginner: 2, intermediate: 0, advanced: 0 },
      categories: [],
      canCreate: !isStudent,
      filters: { sort: 'newest', page: 1 },
      canPickToLearn: isStudent,
      repertoireSongIds: new Set(['s1']),
    })
  );

describe('SongsList', () => {
  it('shows a student plain rows: title, author · key · level, and the learn control', async () => {
    await list(true);
    const rows = screen.getAllByTestId('song-row-action');
    expect(rows).toHaveLength(2);

    const meta = screen.getAllByTestId('song-row-meta');
    expect(meta[0]).toHaveTextContent('Oasis · Em');
    expect(meta[0]).toHaveTextContent('Beginner');
    expect(screen.getByText('Wonderwall')).toBeInTheDocument();

    expect(within(rows[0]).getByText(/In your repertoire/)).toBeInTheDocument();
    expect(within(rows[1]).getByRole('button', { name: 'Want to learn' })).toBeInTheDocument();
  });

  it('has no column headers and no teacher columns for a student', async () => {
    await list(true);
    expect(screen.queryByText('Title')).not.toBeInTheDocument();
    expect(screen.queryByText('Author')).not.toBeInTheDocument();
    expect(screen.queryByText('Learning')).not.toBeInTheDocument();
    expect(screen.queryByText('Mastery')).not.toBeInTheDocument();
    // the search stays
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
  });

  it('keeps the table with its headers for a teacher', async () => {
    await list(false);
    expect(screen.getByText('Title')).toBeInTheDocument();
    expect(screen.getByText('Author')).toBeInTheDocument();
    expect(screen.getByText('Learning')).toBeInTheDocument();
    expect(screen.queryByTestId('song-row-meta')).not.toBeInTheDocument();
    expect(screen.queryByTestId('song-row-action')).not.toBeInTheDocument();
  });

  it('lets a long title wrap on a phone instead of cutting it', async () => {
    await list(false);
    expect(screen.getByText('Wonderwall')).toHaveClass('max-[860px]:whitespace-normal');
  });
});
