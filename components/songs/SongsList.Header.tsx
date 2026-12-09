import type { DataListColumn } from '@/components/shared/DataList';
import { resolveSortLink } from '@/components/shared/list-href.helpers';
import type { SongsListFilters, SongsListSort } from '@/lib/services/songs-list-queries';

import { buildHref } from './songs-list.helpers';

type SortableCol = 'title' | 'author' | 'level' | 'key' | 'added';

/** [ascValue, descValue] per sortable column — 'added' reuses the existing newest/oldest pills. */
const SORT_PAIRS: Record<SortableCol, readonly [SongsListSort, SongsListSort]> = {
  title: ['title', 'title_desc'],
  author: ['author_asc', 'author_desc'],
  level: ['level_asc', 'level_desc'],
  key: ['key_asc', 'key_desc'],
  added: ['oldest', 'newest'],
};

const sortable = (
  col: SortableCol,
  label: string,
  filters: SongsListFilters,
  align?: DataListColumn['align']
): DataListColumn => {
  const { next, direction } = resolveSortLink(SORT_PAIRS[col], filters.sort);
  return { label, align, sort: { href: buildHref({ sort: next }, filters), direction } };
};

/**
 * Column definitions for the songs list.
 *
 * "Learning" and "Mastery" are deliberately not sortable: both are aggregates
 * computed per page after the query, so a header link would promise an ordering
 * the server cannot deliver.
 */
export const songsColumns = (
  t: (key: string) => string,
  filters: SongsListFilters,
  hasAction: boolean,
  isCompact = false
): DataListColumn[] => {
  const columns: DataListColumn[] = [
    sortable('title', t('colTitle'), filters),
    sortable('author', t('colAuthor'), filters),
    sortable('level', t('colLevel'), filters),
    sortable('key', t('listV2.colKeyShort'), filters, 'center'),
  ];
  // Learner columns are staff-only: a student's list carries the pick control instead.
  if (hasAction) return [...columns, { label: '' }];
  columns.push({ label: t('colLearning'), align: 'right' });
  // The open detail panel repeats these two, so the narrowed table drops them.
  if (!isCompact) {
    columns.push(
      { label: t('colMastery'), align: 'right' },
      sortable('added', t('colAdded'), filters, 'right')
    );
  }
  return columns;
};
