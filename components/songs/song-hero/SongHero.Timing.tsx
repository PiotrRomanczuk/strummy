import { getTranslations } from 'next-intl/server';

import type { Song } from '@/components/songs/types';
import { resolveSongTiming } from '@/lib/music-theory/song-tempo';
import { getSongTiming } from '@/lib/services/song-timing-queries';

import { SongHeroFact } from './SongHero.Fact';
import { metreLabel, msToClock } from '../song-format.helpers';
import { SongTempoValue } from '../SongTempoValue';

type Props = { song: Pick<Song, 'id' | 'tempo' | 'time_signature' | 'duration_ms'> };

/**
 * Tempo, metre and length in the song's hero. With an analysed recording, tempo and length are the recording's —
 * the same values as the song card (#1241); without one (or for a student, whom RLS shows no analysis), the
 * song's own.
 */
export const SongHeroTiming = async ({ song }: Props) => {
  const t = await getTranslations('Songs');
  const timing =
    (await getSongTiming(song.id)) ??
    resolveSongTiming({ tempo: song.tempo ?? null, durationMs: song.duration_ms ?? null }, null);
  const fromRecording = t('timingFromRecording');
  const duration =
    timing.durationSeconds === null ? '' : msToClock(Math.floor(timing.durationSeconds) * 1000);

  return (
    <>
      {timing.tempo && (
        <SongHeroFact
          label={t('metaTempo')}
          title={timing.tempo.source === 'recording' ? fromRecording : undefined}
        >
          <SongTempoValue tempo={timing.tempo} />
        </SongHeroFact>
      )}
      {song.time_signature != null && (
        <SongHeroFact label={t('metaTime')}>{metreLabel(song.time_signature)}</SongHeroFact>
      )}
      {duration && (
        <SongHeroFact
          label={t('metaLength')}
          title={timing.lengthSource === 'recording' ? fromRecording : undefined}
        >
          <span data-testid="song-length">{duration}</span>
        </SongHeroFact>
      )}
    </>
  );
};
