import { getTranslations } from 'next-intl/server';

import { FilterChipRow } from '@/components/shared/ListFilters';
import type { SongsListFilters, SongsListResult } from '@/lib/services/songs-list-queries';

import { SongsListAuthorField } from './SongsList.AuthorField';
import { SongsListFiltersDisclosure } from './SongsList.FiltersDisclosure';
import { SongsListFiltersForm } from './SongsList.FiltersForm';
import { SongsListSearchField } from './SongsList.SearchField';
import { levelLabel } from './song-format.helpers';
import { LEVELS, buildHref } from './songs-list.helpers';

type Props = {
  breakdown: SongsListResult['breakdown'];
  filters: SongsListFilters;
};

/**
 * Design v2 1a filter bar. From `md` up: one row (search, key, technique,
 * difficulty from the recording, one sort select with all ten orderings), then
 * level chips with counts, the author field and "Clear filters" when anything
 * is active. On phones everything but the search folds into the disclosure.
 */
export const SongsListFiltersBar = async ({ breakdown, filters }: Props) => {
  const t = await getTranslations('Songs');
  const activeCount = [
    filters.level,
    filters.key,
    filters.author,
    filters.technique,
    filters.difficulty,
  ].filter(Boolean).length;

  return (
    <div className="mb-3 md:flex md:flex-wrap md:items-center md:gap-2">
      {/* keyed by the value so a cleared filter or Back resets the field */}
      <SongsListSearchField key={filters.search ?? ''} filters={filters} />
      <SongsListFiltersDisclosure
        label={
          activeCount > 0 ? t('filtersToggleActive', { count: activeCount }) : t('filtersToggle')
        }
        activeCount={activeCount}
      >
        <SongsListFiltersForm filters={filters} />
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 md:mt-1 md:basis-full">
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
          <SongsListAuthorField key={filters.author ?? ''} filters={filters} />
        </div>
      </SongsListFiltersDisclosure>
    </div>
  );
};
