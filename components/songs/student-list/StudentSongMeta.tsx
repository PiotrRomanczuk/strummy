import { getTranslations } from 'next-intl/server';

import type { Song } from '@/components/songs/types';

import { SongLevelPill } from '../SongsList.LevelPill';
import { levelLabel } from '../song-format.helpers';

/**
 * Meta line of a student's song row on desktop (design v2 "Utwory"):
 * "Author · Key · ● Level". Phones hide it (`ui-datalist-desktop`) — their row
 * has its own meta line.
 */
export const StudentSongMeta = async ({ song }: { song: Song }) => {
  const t = await getTranslations('Songs');
  const text = [song.author, song.key].filter(Boolean).join(' · ');
  if (!text && !song.level) return null;

  return (
    <span
      data-testid="song-row-meta"
      className="ui-datalist-desktop mt-0.5 flex items-center gap-1.5 font-[family-name:var(--sans)] text-[13px] not-italic text-[var(--ink-3)]"
    >
      {text}
      {text && song.level && <span aria-hidden="true">·</span>}
      {song.level && (
        <SongLevelPill
          level={song.level}
          label={levelLabel(song.level, t)}
          textClass="text-[13px]"
        />
      )}
    </span>
  );
};
