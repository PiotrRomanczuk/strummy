import { createClient } from '@/lib/supabase/server';
import { logger } from '@/lib/logger';
import { getChordQuizDays } from './chord-quiz-days-queries';
import {
  bestStreak,
  heatmapWeeks,
  quizStreak,
  totalOfLastDays,
  warsawDay,
} from './chord-quiz-progress.helpers';
import { getChordQuizTotalXp } from './chord-quiz-stats-queries';
import { fetchAllRows } from './fetch-all-rows';

/** Quiz history (Claude Design screen 5): a 12-week answer heatmap and per-chord accuracy. */

export const HEATMAP_WEEKS = 12;
const MASTERED_PCT = 90;

export type ChordMastery = { chordId: string; pct: number; attempts: number };

export type ChordQuizHistory = {
  /** HEATMAP_WEEKS columns × 7 days (Mon→Sun), answers per day. */
  weeks: number[][];
  answers30d: number;
  accuracy30d: number | null;
  sessions30d: number;
  bestStreak: number;
  streak: number;
  totalXp: number;
  mastered: number;
  chordsSeen: number;
  chords: ChordMastery[];
};

type Attempt = { chord_id: string; is_correct: boolean };

/** Accuracy per chord over every attempt, best first; ties go to more attempts. */
async function getChordMastery(studentId: string): Promise<ChordMastery[]> {
  const supabase = await createClient();
  const attempts = await fetchAllRows<Attempt>(
    (from, to) =>
      supabase
        .from('chord_quiz_attempts')
        .select('chord_id, is_correct')
        .eq('student_id', studentId)
        .order('id')
        .range(from, to),
    'attempts'
  ).catch((error: Error) => {
    logger.warn('[chord-quiz-history] attempts error', { error: error.message });
    return [] as Attempt[];
  });

  const byChord = new Map<string, { ok: number; n: number }>();
  for (const { chord_id, is_correct } of attempts) {
    const s = byChord.get(chord_id) ?? { ok: 0, n: 0 };
    byChord.set(chord_id, { ok: s.ok + (is_correct ? 1 : 0), n: s.n + 1 });
  }
  return [...byChord.entries()]
    .map(([chordId, s]) => ({ chordId, pct: Math.round((s.ok / s.n) * 100), attempts: s.n }))
    .sort((a, b) => b.pct - a.pct || b.attempts - a.attempts);
}

export async function getChordQuizHistory(studentId: string, now: Date): Promise<ChordQuizHistory> {
  const [totalXp, days, chords] = await Promise.all([
    getChordQuizTotalXp(studentId),
    getChordQuizDays(studentId),
    getChordMastery(studentId),
  ]);
  const today = warsawDay(now);
  const dayKeys = days.map((d) => d.day);
  const recent = totalOfLastDays(days, today, 30);

  return {
    weeks: heatmapWeeks(days, today, HEATMAP_WEEKS),
    answers30d: recent.answers,
    sessions30d: recent.rounds,
    accuracy30d: recent.answers ? Math.round((recent.correct / recent.answers) * 100) : null,
    bestStreak: bestStreak(dayKeys),
    streak: quizStreak(dayKeys, today),
    totalXp,
    mastered: chords.filter((c) => c.pct >= MASTERED_PCT).length,
    chordsSeen: chords.length,
    chords,
  };
}
