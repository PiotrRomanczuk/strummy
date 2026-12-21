import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { songsColumns } from './SongsList.Header';
import { SONGS_TEMPLATE } from './songs-row.styles';

const t = (key: string) => key;
const filters = {} as SongsListFilters;

/** Tracks in a grid template; `minmax(0, 1fr)` counts as one. */
const trackCount = (template: string) => template.match(/minmax\([^)]*\)|\S+/g)?.length ?? 0;

describe('songs list header vs grid template', () => {
  it.each([false, true])('hasAction=%s: one header per grid track', (hasAction) => {
    const columns = songsColumns(t, filters, hasAction);
    expect(columns).toHaveLength(trackCount(SONGS_TEMPLATE(hasAction)));
  });

  it('staff see mastery and added; students get the pick column instead', () => {
    const labels = (hasAction: boolean) => songsColumns(t, filters, hasAction).map((c) => c.label);
    expect(labels(false)).toEqual(expect.arrayContaining(['colMastery', 'colAdded']));
    expect(labels(true)).not.toEqual(expect.arrayContaining(['colMastery']));
  });
});
