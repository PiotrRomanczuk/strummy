import { fireEvent, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { SongsListFiltersForm } from './SongsList.FiltersForm';

const push = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: jest.fn() }),
}));

const FILTERS: SongsListFilters = { sort: 'newest', page: 1 };

describe('sort select', () => {
  beforeEach(() => push.mockReset());

  it('lists all ten orderings, not just three chips', () => {
    renderWithIntl(<SongsListFiltersForm filters={FILTERS} />);
    const select = screen.getByLabelText('Sort songs') as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual([
      'newest',
      'oldest',
      'title',
      'title_desc',
      'author_asc',
      'author_desc',
      'level_asc',
      'level_desc',
      'key_asc',
      'key_desc',
    ]);
  });

  it.each(['title_desc', 'level_asc', 'key_desc'])('pushes %s and keeps the filters', (value) => {
    renderWithIntl(<SongsListFiltersForm filters={{ ...FILTERS, key: 'Am', page: 3 }} />);
    fireEvent.change(screen.getByLabelText('Sort songs'), { target: { value } });
    expect(push).toHaveBeenCalledWith(`/dashboard/songs?key=Am&sort=${value}`, { scroll: false });
  });
});
