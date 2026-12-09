import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import type { ChordQuizHistory } from '@/lib/services/chord-quiz-history-queries';

import { QuizHistoryHeatmap } from './QuizHistory.Heatmap';
import { QuizHistoryMastery } from './QuizHistory.Mastery';
import { QuizHistoryStats } from './QuizHistory.Stats';

const QUIZ_HREF = '/dashboard/skills/chord-quiz';

/** Design v2 (4a) quiz history: stat tiles, 12-week heatmap, chord mastery rings with a weakest/best toggle. */
export async function QuizHistory({ history, now }: { history: ChordQuizHistory; now: Date }) {
  const t = await getTranslations('Skills');
  const chords = history.chords.map((c) => ({
    ...c,
    name: CHORD_VOICINGS.find((v) => v.id === c.chordId)?.name ?? c.chordId,
  }));

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 p-4 md:p-6">
      <header className="mb-1">
        <Link
          href="/dashboard/skills"
          className="font-mono text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)] no-underline hover:text-foreground"
        >
          {t('historyBack')}
        </Link>
        <h1 className="mt-1 font-serif text-3xl font-semibold tracking-tight">
          {t('historyTitle')}
        </h1>
      </header>
      <QuizHistoryStats history={history} />
      <QuizHistoryHeatmap weeks={history.weeks} now={now} />
      <QuizHistoryMastery chords={chords} quizHref={QUIZ_HREF} />
    </div>
  );
}
