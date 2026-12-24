import { getLocale, getTranslations } from 'next-intl/server';

import { DataListCell } from '@/components/shared/DataList';
import type { Song } from '@/components/songs/types';
import type { SongLearnerSummary } from '@/lib/services/song-detail-queries';

import { MasteryBar } from './MasteryBar';
import { SongLevelPill } from './SongsList.LevelPill';
import { levelLabel } from './song-format.helpers';
import { formatAdded } from './songs-row.styles';

/**
 * The desktop-only columns of a staff song row, in `SONGS_TEMPLATE` order (a
 * student's row has its own meta line, `student-list/StudentSongMeta`).
 */
export const SongRowCells = async ({
  song,
  learnerSummary,
}: {
  song: Song;
  learnerSummary?: SongLearnerSummary;
}) => {
  const [t, locale] = await Promise.all([getTranslations('Songs'), getLocale()]);

  return (
    <>
      <DataListCell>{song.author || '—'}</DataListCell>
      <DataListCell>
        {song.level ? <SongLevelPill level={song.level} label={levelLabel(song.level, t)} /> : '—'}
      </DataListCell>
      <DataListCell mono align="center">
        {song.key ? <span className="font-medium text-[var(--ink)]">{song.key}</span> : '—'}
      </DataListCell>
      <DataListCell mono align="right">
        {learnerSummary?.count ?? 0}
      </DataListCell>
      <DataListCell align="right">
        {learnerSummary ? <MasteryBar percent={learnerSummary.avgMastery} /> : '—'}
      </DataListCell>
      <DataListCell mono align="right">
        <span className="text-[11.5px] text-[var(--ink-4)]">
          {formatAdded(song.created_at, locale)}
        </span>
      </DataListCell>
    </>
  );
};
