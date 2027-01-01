import type { CardPart } from '@/lib/music-theory/song-card';
import {
  deriveSongProgress,
  latestByLabel,
  type SongProgressMark,
  type SongProgressStatus,
} from '@/lib/services/song-part-progress.helpers';

import { PRACTICE_RATES } from '../song-card-link.helpers';

/** The tempos a teacher taps, in percent of the original: the card's practice ladder. */
export const TEMPO_CHOICES: number[] = PRACTICE_RATES.map((rate) => Math.round(rate * 100));

/** One row of the progress panel: a part of the song by its form letter, or the whole song (label null). */
export interface ProgressRow {
  label: string | null;
  /** The card's first part with this letter, for its name; null for the whole song or a part the card lacks. */
  part: CardPart | null;
  /** The newest mark of this row, or null when it was never marked. */
  latest: SongProgressMark | null;
}

/**
 * The rows to mark: one per stored part label (the list the status is derived from), or a single "whole song"
 * row when the song has no parts. The card's parts only lend names — they may be missing or from another take.
 */
export function progressRows(
  partLabels: string[],
  cardParts: CardPart[],
  marks: SongProgressMark[]
): ProgressRow[] {
  const latest = latestByLabel(marks);
  const labels = [...new Set(partLabels)];
  if (labels.length === 0) return [{ label: null, part: null, latest: latest.get(null) ?? null }];
  return labels.map((label) => ({
    label,
    part: cardParts.find((part) => part.label === label) ?? null,
    latest: latest.get(label) ?? null,
  }));
}

/** The song's status from its parts, by the same rule the rest of Strummy uses (#1136). */
export function progressStatus(
  partLabels: string[],
  marks: SongProgressMark[]
): SongProgressStatus {
  return deriveSongProgress(partLabels, marks).status;
}
