import { getTranslations } from 'next-intl/server';

import { DataListActionCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import type { Song } from '@/components/songs/types';
import type { SongLearnerSummary } from '@/lib/services/song-detail-queries';
import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { AlbumThumb } from './AlbumThumb';
import { SongRowCells } from './SongsList.Row.Cells';
import { levelLabel } from './song-format.helpers';
import { buildHref } from './songs-list.helpers';
import { SONGS_TEMPLATE, titleMetaClass } from './songs-row.styles';

export const SongRow = async ({
  song,
  untitledFallback,
  filters,
  learnerSummary,
  action,
  isCompact = false,
}: {
  song: Song;
  untitledFallback: string;
  /** Current list filters — the row link opens the panel via `?selected=`, keeping every other filter intact. */
  filters: SongsListFilters;
  learnerSummary?: SongLearnerSummary;
  /** Student-only "want to learn" control; absent for every other viewer. */
  action?: React.ReactNode;
  /** The detail panel is open, so the table drops the columns it repeats. */
  isCompact?: boolean;
}) => {
  const t = await getTranslations('Songs');
  const title = song.title || untitledFallback;
  const isSelected = filters.selected === song.id;
  // Design "Song List Mobile" pairs artist with key on the collapsed row; level
  // moves into the detail sheet, where there is room to label it.
  // A student has no learner trail, so the level moves into the meta line (design 1b).
  const mobileMeta = [
    song.author,
    song.key,
    action && song.level ? levelLabel(song.level, t) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const titleMeta = [song.category, song.release_year].filter(Boolean).join(' · ');

  return (
    <DataListRow
      template={SONGS_TEMPLATE(Boolean(action), isCompact)}
      // Clicking the open row closes the panel — tabs and rows toggle, they
      // do not trap.
      href={buildHref({ selected: isSelected ? undefined : song.id }, filters)}
      label={title}
      selected={isSelected}
      mobileMeta={mobileMeta || undefined}
      mobileSplit
      dense
      // Staff: "58%" over "6 learning" (design 1b). A student's own pick control
      // lives in the action cell, and learner numbers are staff-only data.
      mobileTrail={
        action ? undefined : (
          <span className="flex flex-col items-end gap-0.5">
            {learnerSummary && (
              <span className="font-[family-name:var(--mono)] text-xs text-[var(--ink-3)]">
                {learnerSummary.avgMastery}%
              </span>
            )}
            <span className="text-[11px] text-[var(--ink-4)]">
              {t('learnersShort', { count: learnerSummary?.count ?? 0 })}
            </span>
          </span>
        )
      }
    >
      <DataListTitle>
        <span className="flex min-w-0 items-center gap-2.5">
          <AlbumThumb songId={song.id} coverImageUrl={song.cover_image_url} />
          <span className="min-w-0">
            <span className="block">{title}</span>
            {titleMeta && <span className={titleMetaClass}>{titleMeta}</span>}
          </span>
        </span>
      </DataListTitle>
      <SongRowCells
        song={song}
        learnerSummary={learnerSummary}
        compact={isCompact}
        isStudentView={Boolean(action)}
      />
      {action && <DataListActionCell testId="song-row-action">{action}</DataListActionCell>}
    </DataListRow>
  );
};
