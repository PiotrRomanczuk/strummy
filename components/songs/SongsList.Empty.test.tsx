import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { SongsListEmpty } from './SongsList.Empty';

const BASE: SongsListFilters = { sort: 'newest', page: 1 };

describe('SongsListEmpty', () => {
  it.each([
    ['technique', { technique: 'palm_mute' as const }],
    ['difficulty', { difficulty: 'no_barre' as const }],
    ['category', { category: 'Rock' }],
    ['search', { search: 'wonder' }],
  ])('treats a %s filter as "nothing matches", not "empty library"', (_name, extra) => {
    renderWithIntl(<SongsListEmpty filters={{ ...BASE, ...extra }} canCreate />);
    expect(screen.getByText('No songs match the current filters.')).toBeInTheDocument();
    expect(screen.queryByText('No songs in the library yet.')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute(
      'href',
      '/dashboard/songs'
    );
  });

  it('names the active filters under the title', () => {
    renderWithIntl(
      <SongsListEmpty
        filters={{ ...BASE, technique: 'palm_mute', level: 'advanced' }}
        canCreate={false}
      />
    );
    expect(screen.getByText(/Technique: Palm mute · Level: Advanced/)).toBeInTheDocument();
  });

  it('keeps the chosen sort when clearing filters', () => {
    renderWithIntl(<SongsListEmpty filters={{ ...BASE, sort: 'title', key: 'Am' }} canCreate />);
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute(
      'href',
      '/dashboard/songs?sort=title'
    );
  });

  it('offers "+ New song" in an empty library to a teacher', () => {
    renderWithIntl(<SongsListEmpty filters={BASE} canCreate />);
    expect(screen.getByText('No songs in the library yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '+ New song' })).toHaveAttribute(
      'href',
      '/dashboard/songs/new'
    );
  });

  it('shows no create action to a viewer who cannot create songs', () => {
    renderWithIntl(<SongsListEmpty filters={BASE} canCreate={false} />);
    expect(screen.queryByRole('link', { name: '+ New song' })).not.toBeInTheDocument();
  });
});
