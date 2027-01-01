import { youtubeId } from './song-card';
import { recordingTempo, type SongTempo, type SongTiming } from './song-tempo';

/** Same recording: the same YouTube video in any link form, or the same address. */
export function isSameRecording(a: string | null, b: string): boolean {
  const id = youtubeId(a);
  return id ? id === youtubeId(b) : a === b;
}

export interface SongMapFacts {
  recordingUrl: string;
  analysedOn: string | null;
  bpm: number;
  feltBpm: number | null;
}

/**
 * The tempo and analysis date the song map shows. The analysis' own tempo and date count only when the analysis
 * is of the recording the map's parts come from; otherwise the parts' recording sets both (a scale from another
 * recording would multiply the wrong sections' BPM).
 */
export function mapTempoAndDate(
  map: SongMapFacts,
  timing: SongTiming | null
): { tempo: SongTempo; analysedOn: string | null } {
  const own = timing?.tempo;
  if (own?.source === 'recording' && timing && isSameRecording(timing.sourceUrl, map.recordingUrl))
    return { tempo: own, analysedOn: timing.analysedOn };
  return {
    tempo: recordingTempo({
      recordingBpm: map.bpm,
      feltBpm: map.feltBpm,
      songBpm: timing?.songBpm ?? null,
    }),
    analysedOn: map.analysedOn,
  };
}
