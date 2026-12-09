import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { SongRequestButton } from './requests/SongRequestButton';
import { levelLabel } from './song-format.helpers';
import { clearFiltersHref, hasActiveFilters } from './songs-list.helpers';

type Translate = ReturnType<typeof useTranslations>;

/** "Technique: Palm mute · Level: Advanced" — what is narrowing the list. */
const describeFilters = (f: SongsListFilters, t: Translate): string =>
  [
    f.search && `${t('listV2.filterSearchLabel')}: ${f.search}`,
    f.technique && `${t('filterTechniqueLabel')}: ${t(`techniqueName.${f.technique}`)}`,
    f.difficulty && `${t('filterDifficultyLabel')}: ${t(`difficultyFilter.${f.difficulty}`)}`,
    f.level && `${t('filterLevelLabel')}: ${levelLabel(f.level, t)}`,
    f.key && `${t('filterKeyLabel')}: ${f.key}`,
    f.author && `${t('listV2.filterAuthorLabel')}: ${f.author}`,
    f.category && `${t('filterCategoryLabel')}: ${f.category}`,
  ]
    .filter(Boolean)
    .join(' · ');

/**
 * Design v2 1c: "nothing matches the filters" and "the library is empty" are
 * different states with different exits. Every narrowing filter counts —
 * technique, difficulty and category included.
 */
export const SongsListEmpty = ({
  filters,
  canCreate,
  canRequest = false,
}: {
  filters: SongsListFilters;
  canCreate: boolean;
  /** Student: an empty library offers "Request a song" instead of "New song". */
  canRequest?: boolean;
}) => {
  const t = useTranslations('Songs');
  const isFiltered = hasActiveFilters(filters);

  return (
    <div className="flex flex-col items-center gap-2 font-[family-name:var(--sans)] text-[var(--ink)] not-italic">
      <h2 className="m-0 font-[family-name:var(--serif)] text-lg font-normal">
        {isFiltered
          ? t('listV2.emptyNoMatchTitle')
          : t(canRequest ? 'listV2.emptyLibraryStudent' : 'listV2.emptyLibraryTitle')}
      </h2>
      {(isFiltered || !canRequest) && (
        <p className="m-0 text-[13px] text-[var(--ink-3)]">
          {isFiltered ? describeFilters(filters, t) : t('listV2.emptyLibraryHint')}
        </p>
      )}
      {isFiltered ? (
        <Button variant="secondary" size="sm" asChild className="mt-1">
          <Link href={clearFiltersHref(filters)}>{t('clearFilters')}</Link>
        </Button>
      ) : canRequest ? (
        <SongRequestButton />
      ) : (
        canCreate && (
          <Button asChild className="mt-1">
            <Link href="/dashboard/songs/new">{t('newSongLink')}</Link>
          </Button>
        )
      )}
    </div>
  );
};
