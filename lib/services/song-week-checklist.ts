import type { SongCard } from '@/lib/music-theory/song-card';
import { isApproved, type CardReview } from '@/lib/music-theory/song-card-review';

/**
 * How ready a song is, for the song-week project (#2668). Pure: every item is read from the song's data, nothing
 * is ticked by hand.
 */
export type ChecklistKey = 'analysis' | 'chords' | 'strum' | 'lyrics' | 'tab' | 'note' | 'exercise';

export interface ChecklistItem {
  key: ChecklistKey;
  isDone: boolean;
}

export interface SongReadinessInput {
  /** Null when the song has no usable recording analysis. */
  card: SongCard | null;
  /** The review of that same recording (`reviewFromRow` drops reviews of other recordings). */
  review: CardReview;
  lyricsWithChords: string | null;
  tabLink: string | null;
  tabNotation: string | null;
  note: string | null;
  exerciseCount: number;
}

const hasText = (value: string | null): boolean => Boolean(value?.trim());

export function songReadiness(input: SongReadinessInput): ChecklistItem[] {
  const { card, review } = input;
  // Chords are approved per group of parts; a card without parts has nothing that could be approved.
  const areChordsApproved =
    card !== null && card.parts.length > 0 && card.parts.every((part) => isApproved(review, part));
  const done: Record<ChecklistKey, boolean> = {
    analysis: card !== null,
    chords: areChordsApproved,
    strum: card !== null && Object.keys(review.strums).length > 0,
    lyrics: hasText(input.lyricsWithChords),
    tab: hasText(input.tabLink) || hasText(input.tabNotation),
    note: hasText(input.note),
    exercise: input.exerciseCount > 0,
  };
  return (Object.keys(done) as ChecklistKey[]).map((key) => ({ key, isDone: done[key] }));
}
