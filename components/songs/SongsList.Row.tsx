import { getTranslations } from 'next-intl/server';

import { DataListActionCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import type { Song } from '@/components/songs/types';
import type { SongLearnerSummary } from '@/lib/services/song-detail-queries';

import { AlbumThumb } from './AlbumThumb';
import { SongRowCells } from './SongsList.Row.Cells';
import { StudentSongMeta } from './student-list/StudentSongMeta';
import { levelLabel } from './song-format.helpers';
import { SONGS_TEMPLATE, titleMetaClass } from './songs-row.styles';

export const SongRow = async ({
  song,
  untitledFallback,
  learnerSummary,
  action,
}: {
  song: Song;
  untitledFallback: string;
  learnerSummary?: SongLearnerSummary;
  /** Student-only "want to learn" control; absent for every other viewer. */
  action?: React.ReactNode;
}) => {
  const t = await getTranslations('Songs');
  const title = song.title || untitledFallback;
  // Design "Song List Mobile" pairs artist with key on the collapsed row; level
  // is on the song page.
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
      template={SONGS_TEMPLATE(Boolean(action))}
      href={`/dashboard/songs/${song.id}`}
      label={title}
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
            {/* A phone row has the height to show a long title in full (#2308). */}
            <span className="block truncate max-[860px]:whitespace-normal max-[860px]:break-words">
              {title}
            </span>
            {/* The student's desktop row shows author · key · level instead (design v2). */}
            {titleMeta && (
              <span className={`${titleMetaClass}${action ? ' ui-datalist-mobile-meta' : ''}`}>
                {titleMeta}
              </span>
            )}
            {action && <StudentSongMeta song={song} />}
          </span>
        </span>
      </DataListTitle>
      {!action && <SongRowCells song={song} learnerSummary={learnerSummary} />}
      {action && <DataListActionCell testId="song-row-action">{action}</DataListActionCell>}
    </DataListRow>
  );
};
