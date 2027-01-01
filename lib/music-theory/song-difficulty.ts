/**
 * Difficulty measured from a song's recording (OpenProject #2420): pure rules over the numbers in
 * `song_analyses.analysis -> 'metrics'`, read through `public.song_difficulty_metrics()`. Null means the
 * analysis did not measure it; a song with an unknown value never passes a filter that needs it.
 *
 * Thresholds were checked on the dev catalog on 2026-12-05: 373 of 468 songs have metrics.
 *   barre_share            p10 0 · p25 0.10 · p50 0.29 · p75 0.68 · p90 1
 *   chord_changes_per_bar  p10 0.47 · p25 0.69 · p50 0.91 · p75 1.21 · p90 1.52
 *   strum_off_beat         p10 0.41 · p25 0.50 · p50 0.60 · p75 0.69 · p90 0.76  (13 songs without)
 *   strum_sixteenths       p10 0.03 · p25 0.09 · p50 0.25 · p75 0.40 · p90 0.49  (13 songs without)
 * Songs each filter keeps: no_barre 69 (18%), easy_changes 97 (26%), steady_strum 59 (16%).
 * The first proposal (changes ≤ 0.5, off-beat ≤ 0.3, sixteenths ≤ 0.1) kept 43, and about 10 songs:
 * the off-beat share of a strummed song is rarely below 0.4, so the strum limits follow the lower quartile.
 */

import type { SongLevel } from '@/components/shared/level-label.helpers';

export interface SongDifficultyMetrics {
  barreShare: number | null;
  chordChangesPerBar: number | null;
  strumOffBeat: number | null;
  strumSixteenths: number | null;
  chordCount: number | null;
}

export const DIFFICULTY_FILTERS = ['no_barre', 'easy_changes', 'steady_strum'] as const;
export type DifficultyFilter = (typeof DIFFICULTY_FILTERS)[number];

/** Share of chords played as barre chords at or below which a song counts as "no barre". */
export const NO_BARRE_MAX_SHARE = 0.05;
/** Chord changes per bar at or below which the changes count as easy. */
export const EASY_CHANGES_MAX_PER_BAR = 0.7;
/** Share of strums off the beat, and of sixteenth strums, at or below which the strumming is steady. */
export const STEADY_STRUM_MAX_OFF_BEAT = 0.5;
export const STEADY_STRUM_MAX_SIXTEENTHS = 0.15;

export const isDifficultyFilter = (value: string): value is DifficultyFilter =>
  (DIFFICULTY_FILTERS as readonly string[]).includes(value);

const atMost = (value: number | null, max: number): boolean => value !== null && value <= max;

export function matchesDifficulty(
  metrics: SongDifficultyMetrics,
  filter: DifficultyFilter
): boolean {
  switch (filter) {
    case 'no_barre':
      return atMost(metrics.barreShare, NO_BARRE_MAX_SHARE);
    case 'easy_changes':
      return atMost(metrics.chordChangesPerBar, EASY_CHANGES_MAX_PER_BAR);
    case 'steady_strum':
      return (
        atMost(metrics.strumOffBeat, STEADY_STRUM_MAX_OFF_BEAT) &&
        atMost(metrics.strumSixteenths, STEADY_STRUM_MAX_SIXTEENTHS)
      );
  }
}

/** Above these a dimension counts twice: mostly barre chords, two changes in most bars, busy strumming. */
const HEAVY_BARRE_SHARE = 0.5;
const FAST_CHANGES_PER_BAR = 1.2;
const BUSY_STRUM_OFF_BEAT = 0.7;
const BUSY_STRUM_SIXTEENTHS = 0.35;
const MANY_CHORDS = 7;
const BEGINNER_MAX_SCORE = 2;
const INTERMEDIATE_MAX_SCORE = 4;

const steps = (value: number | null, easyMax: number, hardMin: number): number => {
  if (value === null || value <= easyMax) return 0;
  return value > hardMin ? 2 : 1;
};

function strumScore(m: SongDifficultyMetrics): number {
  if (m.strumOffBeat === null || m.strumSixteenths === null) return 0;
  if (m.strumOffBeat > BUSY_STRUM_OFF_BEAT || m.strumSixteenths > BUSY_STRUM_SIXTEENTHS) return 2;
  return matchesDifficulty(m, 'steady_strum') ? 0 : 1;
}

/**
 * A level suggested from the recording, for a song whose `level` nobody set. Score 0–7: barre (0–2),
 * changes (0–2), strumming (0–2), more than 7 chords (1). On dev this gives 88 beginner, 208 intermediate
 * and 77 advanced of 373 songs. Null when the analysis measured neither barre chords nor changes.
 */
export function suggestedLevel(metrics: SongDifficultyMetrics): SongLevel | null {
  if (metrics.barreShare === null && metrics.chordChangesPerBar === null) return null;
  const score =
    steps(metrics.barreShare, NO_BARRE_MAX_SHARE, HEAVY_BARRE_SHARE) +
    steps(metrics.chordChangesPerBar, EASY_CHANGES_MAX_PER_BAR, FAST_CHANGES_PER_BAR) +
    strumScore(metrics) +
    (metrics.chordCount !== null && metrics.chordCount > MANY_CHORDS ? 1 : 0);
  if (score <= BEGINNER_MAX_SCORE) return 'beginner';
  if (score <= INTERMEDIATE_MAX_SCORE) return 'intermediate';
  return 'advanced';
}
