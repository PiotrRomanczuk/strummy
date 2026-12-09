import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';

import { LabSongFilters } from './LabSongFilters';

const sources: [string, string][] = [
  ['liked', 'Liked'],
  ['tabs', 'Tabs'],
  ['logic', 'Logic projects'],
];

describe('LabSongFilters', () => {
  it('renders "must appear in" as chips that submit the repeated `has` param', async () => {
    await renderServerTree(
      LabSongFilters({ action: '/lab/songs', q: 'oasis', has: ['tabs'], sort: 'name', sources })
    );
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    boxes.forEach((box) => expect(box).toHaveAttribute('name', 'has'));
    expect(screen.getByRole('checkbox', { name: 'Tabs' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Liked' })).not.toBeChecked();
  });

  it('has no native select and offers Clear only when a filter is active', async () => {
    const { container, unmount } = await renderServerTree(
      LabSongFilters({ action: '/lab/songs', q: '', has: [], sort: 'sources', sources })
    );
    expect(container.querySelector('select:not([aria-hidden])')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Clear' })).not.toBeInTheDocument();
    unmount();

    await renderServerTree(
      LabSongFilters({ action: '/lab/songs', q: '', has: ['liked'], sort: 'sources', sources })
    );
    expect(screen.getByRole('link', { name: 'Clear' })).toHaveAttribute('href', '/lab/songs');
  });
});
