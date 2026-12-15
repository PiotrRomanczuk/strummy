import { SONG_LEVELS } from '@/components/shared/level-label.helpers';
import type {
  SongListLevel,
  SongsListFilters,
  SongsListSort,
} from '@/lib/services/songs-list-queries';

export const LEVELS: readonly SongListLevel[] = SONG_LEVELS;

/** The sort-pill row's own values — a subset of `SongsListSort`, which also
 * carries the `_asc`/`_desc` pairs the sortable table headers use. */
type PillSort = Extract<SongsListSort, 'newest' | 'oldest' | 'title'>;

export const SORTS: PillSort[] = ['newest', 'oldest', 'title'];

export const SORT_LABEL_KEYS: Record<PillSort, string> = {
  newest: 'sortNewest',
  oldest: 'sortOldest',
  title: 'sortTitle',
};

/** Every sort value the page accepts, in the order the sort select lists them. */
export const ALL_SORTS: readonly SongsListSort[] = [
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
];

/** Keys under `Songs.listV2` for the sort select's option labels. */
export const ALL_SORT_LABEL_KEYS: Record<SongsListSort, string> = {
  newest: 'sortNewest',
  oldest: 'sortOldest',
  title: 'sortTitle',
  title_desc: 'sortTitleDesc',
  author_asc: 'sortAuthorAsc',
  author_desc: 'sortAuthorDesc',
  level_asc: 'sortLevelAsc',
  level_desc: 'sortLevelDesc',
  key_asc: 'sortKeyAsc',
  key_desc: 'sortKeyDesc',
};

/** Filters that narrow the list (sort, page and selection do not). */
export const hasActiveFilters = (f: SongsListFilters): boolean =>
  Boolean(f.search || f.level || f.key || f.author || f.category || f.technique || f.difficulty);

/** Drops every narrowing filter (and the open panel) but keeps the chosen sort. */
export const clearFiltersHref = (current: SongsListFilters): string =>
  buildHref(
    {
      search: undefined,
      level: undefined,
      key: undefined,
      author: undefined,
      category: undefined,
      technique: undefined,
      difficulty: undefined,
      selected: undefined,
    },
    current
  );

/** All musical keys offered as a filter (mirrors the edit form). */
export const KEYS = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
  'Cm',
  'C#m',
  'Dm',
  'D#m',
  'Em',
  'Fm',
  'F#m',
  'Gm',
  'G#m',
  'Am',
  'A#m',
  'Bm',
] as const;

/**
 * Build a `/dashboard/songs` href from the current filters plus an override.
 * Changing any filter (other than `page`) resets pagination to page 1.
 */
export const buildHref = (next: Partial<SongsListFilters>, current: SongsListFilters): string => {
  const merged = { ...current, ...next };
  // Any change other than `page` or `selected` resets pagination — but
  // opening/closing the panel shouldn't reset the page underneath it.
  const resetsPage = !('page' in next) && !('selected' in next);
  const params = new URLSearchParams();
  if (merged.level) params.set('level', merged.level);
  if (merged.key) params.set('key', merged.key);
  if (merged.author) params.set('author', merged.author);
  if (merged.category) params.set('category', merged.category);
  if (merged.technique) params.set('technique', merged.technique);
  if (merged.difficulty) params.set('difficulty', merged.difficulty);
  if (merged.search) params.set('search', merged.search);
  if (merged.sort !== 'newest') params.set('sort', merged.sort);
  const page = resetsPage ? 1 : merged.page;
  if (page > 1) params.set('page', String(page));
  if (merged.selected) params.set('selected', merged.selected);
  const qs = params.toString();
  return qs ? `/dashboard/songs?${qs}` : '/dashboard/songs';
};
