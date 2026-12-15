import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';

import { SongsListEmpty } from './SongsList.Empty';

jest.mock('@/app/actions/song-requests', () => ({ submitSongRequest: jest.fn() }));
jest.mock('@/hooks/useMediaQuery', () => ({ useMediaQuery: () => true }));

describe('SongsListEmpty for a student', () => {
  it('offers "Request a song", not "New song", in an empty library', () => {
    renderWithIntl(
      <SongsListEmpty filters={{ sort: 'newest', page: 1 }} canCreate={false} canRequest />
    );
    expect(screen.getByText('The library is still empty.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Request a Song' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: '+ New song' })).not.toBeInTheDocument();
  });

  it('still offers "Clear filters" when filters hide everything', () => {
    renderWithIntl(
      <SongsListEmpty
        filters={{ sort: 'newest', page: 1, technique: 'slide' }}
        canCreate={false}
        canRequest
      />
    );
    expect(screen.getByRole('link', { name: 'Clear filters' })).toBeInTheDocument();
  });
});
