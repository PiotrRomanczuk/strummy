import { getTranslations } from 'next-intl/server';

import { FilterChipRow } from '@/components/shared/ListFilters';
import type { SongsListFilters, SongsListResult } from '@/lib/services/songs-list-queries';

import { SongsListAuthorField } from './SongsList.AuthorField';
import { SongsListFiltersDisclosure } from './SongsList.FiltersDisclosure';
import { SongsListFiltersForm } from './SongsList.FiltersForm';
import { SongsListSearchField } from './SongsList.SearchField';
import { levelLabel } from './song-format.helpers';
import { LEVELS, buildHref, clearFiltersHref } from './songs-list.helpers';

type Props = {
  total: number;
  breakdown: SongsListResult['breakdown'];
  filters: SongsListFilters;
  /** A student's desktop list keeps the search and the level chips only (design v2). */
  isStudent?: boolean;
};

/**
 * Design v2 1a filter bar. From `md` up: one row (search, key, technique,
 * difficulty from the recording, one sort select with all ten orderings), then
 * level chips with counts, the author field and "Clear filters" when anything
 * is active. On phones everything but the search folds into the disclosure.
 */
export const SongsListFiltersBar = async ({
  total,
  breakdown,
  filters,
  isStudent = false,
}: Props) => {
  const t = await getTranslations('Songs');
  const activeCount = [
    filters.level,
    filters.key,
    filters.author,
    filters.technique,
    filters.difficulty,
  ].filter(Boolean).length;

  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      {/* keyed by the value so a cleared filter or Back resets the field */}
      <SongsListSearchField key={filters.search ?? ''} filters={filters} />
      <SongsListFiltersDisclosure
        label={
          activeCount > 0 ? t('filtersToggleActive', { count: activeCount }) : t('filtersToggle')
        }
        activeCount={activeCount}
        clearHref={clearFiltersHref(filters)}
        clearLabel={t('listV2.filtersClear')}
        showLabel={t('listV2.filtersShow', { count: total })}
      >
        {/* Same breakpoint as the grid collapse (`design-tokens.css`): phones keep the full form. */}
        <div className={isStudent ? 'contents min-[861px]:hidden' : 'contents'}>
          <SongsListFiltersForm filters={filters} />
        </div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 max-md:order-first md:mt-1 md:basis-full">
          <FilterChipRow
            label={t('filterLevelLabel')}
            chips={LEVELS.map((lvl) => ({
              key: lvl,
              href: buildHref({ level: filters.level === lvl ? undefined : lvl }, filters),
              label: levelLabel(lvl, t),
              isActive: filters.level === lvl,
              count: breakdown[lvl],
            }))}
          />
          <div className={isStudent ? 'contents min-[861px]:hidden' : 'contents'}>
            <SongsListAuthorField key={filters.author ?? ''} filters={filters} />
          </div>
        </div>
      </SongsListFiltersDisclosure>
    </div>
  );
};
