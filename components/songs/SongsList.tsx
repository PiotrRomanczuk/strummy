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
import { SongsListPanel } from './SongsList.Panel';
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
  const selectedSong = filters.selected
    ? (songs.find((s) => s.id === filters.selected) ?? null)
    : null;
  // Narrow the table only while the panel is actually shown: `?selected=`
  // survives paging and filtering even when that song is off this page.
  const isCompact = Boolean(selectedSong);

  return (
    <div className="min-h-full bg-[var(--ivory)] px-4 pt-5 pb-16 text-[13px] leading-[1.4] text-[var(--ink)] md:px-8 md:pt-7">
      <SongsListHeading
        total={total}
        filters={filters}
        canCreate={canCreate}
        canRequest={canPickToLearn}
      />
      <SongsListFiltersBar total={total} breakdown={breakdown} filters={filters} />
      <div className="flex items-start gap-5">
        <div className="min-w-0 flex-1">
          {/* The tab strip is the table's top edge, so it lives in the list
              column: with the detail panel open it stays as wide as the table. */}
          <SongsListCategoryTabs categories={categories} total={total} filters={filters} />
          <DataList
            columns={songsColumns(t, filters, canPickToLearn, isCompact)}
            template={SONGS_TEMPLATE(canPickToLearn, isCompact)}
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
                filters={filters}
                learnerSummary={learnerSummaries[song.id]}
                isCompact={isCompact}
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
        {selectedSong && (
          <SongsListPanel
            song={selectedSong}
            filters={filters}
            untitledFallback={t('untitledFallback')}
            canPickToLearn={canPickToLearn}
            isInRepertoire={Boolean(repertoireSongIds?.has(selectedSong.id))}
          />
        )}
      </div>
    </div>
  );
};
