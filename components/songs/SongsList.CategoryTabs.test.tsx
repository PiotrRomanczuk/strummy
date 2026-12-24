/** The genre tabs above the songs list: "Any" always leads with the count of every genre, a second click clears a tab. */

import { screen } from '@testing-library/react';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { SongsListCategoryTabs } from './SongsList.CategoryTabs';

const CATEGORIES = [
  { category: 'Rock', count: 12 },
  { category: 'R&B / Soul', count: 3 },
];
const open = (filters: Partial<SongsListFilters> = {}, categories = CATEGORIES) =>
  renderServerTree(
    <SongsListCategoryTabs
      categories={categories}
      total={20}
      filters={{ sort: 'newest', page: 1, ...filters }}
    />
  );
const tabs = () =>
  screen.queryAllByRole('tab').map((tab) => ({
    name: tab.textContent,
    isSelected: tab.getAttribute('aria-selected') === 'true',
    href: tab.getAttribute('href'),
  }));

describe('SongsListCategoryTabs', () => {
  it('leads with "Any" and links each genre, special characters included', async () => {
    await open();
    expect(tabs()).toEqual([
      { name: 'Any20', isSelected: true, href: '/dashboard/songs' },
      { name: 'Rock12', isSelected: false, href: '/dashboard/songs?category=Rock' },
      {
        name: 'R&B / Soul3',
        isSelected: false,
        href: '/dashboard/songs?category=R%26B+%2F+Soul',
      },
    ]);
  });

  it('keeps the other filters, starts at page 1 and clears the open tab on a second click', async () => {
    await open({ category: 'Rock', level: 'beginner', page: 3 });
    expect(tabs().map(({ isSelected, href }) => [isSelected, href])).toEqual([
      [false, '/dashboard/songs?level=beginner'],
      [true, '/dashboard/songs?level=beginner'],
      [false, '/dashboard/songs?level=beginner&category=R%26B+%2F+Soul'],
    ]);
  });

  it('shows no strip when no song has a genre', async () => {
    await open({}, []);
    expect(tabs()).toEqual([]);
  });
});
