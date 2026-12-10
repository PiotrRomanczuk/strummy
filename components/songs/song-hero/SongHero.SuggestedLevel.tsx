import { getTranslations } from 'next-intl/server';

import { suggestedLevel } from '@/lib/music-theory/song-difficulty';
import { getSongDifficultyMetrics } from '@/lib/services/song-difficulty-queries';

import { levelLabel } from '../song-format.helpers';

type Props = { songId: string };

/**
 * For staff, on a song whose `level` nobody set: the level suggested from the recording (OpenProject #2420).
 * Only shown — never written to `songs.level`. Fetches its own metrics; gone when the song has no analysis.
 */
export const SongHeroSuggestedLevel = async ({ songId }: Props) => {
  const metrics = await getSongDifficultyMetrics(songId);
  const level = metrics ? suggestedLevel(metrics) : null;
  if (!level) return null;

  const t = await getTranslations('Songs');
  return (
    <>
      <span>·</span>
      <span data-testid="song-suggested-level">
        {t('suggestedLevel', { level: levelLabel(level, t) })}
      </span>
    </>
  );
};
