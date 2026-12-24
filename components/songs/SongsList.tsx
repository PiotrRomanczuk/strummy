import { getTranslations } from 'next-intl/server';

import type { Song } from '@/components/songs/types';
import { getSongsLearnerSummaries } from '@/lib/services/song-detail-queries';
import type { SongsListFilters, SongsListResult } from '@/lib/services/songs-list-queries';

import { DataList } from '@/components/shared/DataList';
import { ListPagination } from '@/components/shared/ListPagination';

import { SongsListCategoryTabs } from './SongsList.CategoryTabs';
import { SongsListEmpty } from './SongsList.Empty';
import { SongsListFiltersBar } from './SongsList.Filters';
import { SongsListHeading } from './SongsList.Heading';
import { songsColumns } from './SongsList.Header';
import { SongsListPhoneLinks } from './SongsList.PhoneLinks';
import { SongRow } from './SongsList.Row';
import { buildHref } from './songs-list.helpers';
import { SONGS_TEMPLATE } from './songs-row.styles';
import { WantToLearnButton } from './WantToLearnButton';

type Props = {
  songs: Song[];
  total: number;
  page: number;
  totalPages: number;
  breakdown: SongsListResult['breakdown'];
  categories: SongsListResult['categories'];
  canCreate: boolean;
  filters: SongsListFilters;
  /** Student viewers get a per-row "want to learn" control. */
  canPickToLearn?: boolean;
  /** Song ids already in the viewer's repertoire — one query, not one per row. */
  repertoireSongIds?: Set<string>;
};

export const SongsList = async ({
  songs,
  total,
  page,
  totalPages,
  breakdown,
  categories,
  canCreate,
  filters,
  canPickToLearn = false,
  repertoireSongIds,
}: Props) => {
  const t = await getTranslations('Songs');
  // Learner numbers are staff-only data: a student's list never asks for them.
  const learnerSummaries = canPickToLearn
    ? {}
    : await getSongsLearnerSummaries(songs.map((s) => s.id));

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pt-5 pb-16 text-[13px] leading-[1.4] text-[var(--ink)] md:px-8 md:pt-7">
      <SongsListHeading
        total={total}
        filters={filters}
        canCreate={canCreate}
        canRequest={canPickToLearn}
      />
      <SongsListFiltersBar
        total={total}
        breakdown={breakdown}
        filters={filters}
        isStudent={canPickToLearn}
      />
      <div className="min-w-0">
        {/* A student's desktop list is one plain card; the genre tabs stay on phones. */}
        <div className={canPickToLearn ? 'min-[861px]:hidden' : undefined}>
          <SongsListCategoryTabs categories={categories} total={total} filters={filters} />
        </div>
        <DataList
          hideHeader={canPickToLearn}
          className={
            canPickToLearn
              ? 'min-[861px]:rounded-[10px]! min-[861px]:border-t! min-[861px]:border-t-[var(--rule)]!'
              : undefined
          }
          columns={songsColumns(t, filters, canPickToLearn)}
          template={SONGS_TEMPLATE(canPickToLearn)}
          attached={categories.length > 0}
          dense
          empty={
            <SongsListEmpty filters={filters} canCreate={canCreate} canRequest={canPickToLearn} />
          }
        >
          {songs.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              untitledFallback={t('untitledFallback')}
              learnerSummary={learnerSummaries[song.id]}
              action={
                canPickToLearn ? (
                  <WantToLearnButton
                    songId={song.id}
                    variant="compact"
                    // The list only knows membership, not whether the entry is
                    // still removable, so an existing row renders as locked.
                    // Undo lives on the song page, which has the full entry.
                    initial={
                      repertoireSongIds?.has(song.id)
                        ? { kind: 'added-locked' }
                        : { kind: 'absent' }
                    }
                  />
                ) : undefined
              }
            />
          ))}
        </DataList>
        {canCreate && <SongsListPhoneLinks />}
        <ListPagination
          page={page}
          totalPages={totalPages}
          hrefForPage={(p) => buildHref({ page: p }, filters)}
          labels={{
            prev: t('prevPage'),
            next: t('nextPage'),
            status: t('pageOf', { page, total: totalPages }),
          }}
        />
      </div>
    </div>
  );
};
