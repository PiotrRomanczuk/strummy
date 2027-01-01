'use client';

import Link from 'next/link';
import { ArrowRight, Clock, Flame, RotateCcw, Zap } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { buttonVariants, Button } from '@/components/ui/button';
import { xpFor } from '@/lib/services/chord-quiz-progress.helpers';
import { cn } from '@/lib/utils';
import { type ChordQuizAttemptInput } from '@/schemas/ChordQuizAttemptSchema';
import { type QuizQuestion } from './chord-quiz.helpers';
import { ROUND_EYEBROW, ROUND_SERIF, verdictKey } from './chord-quiz.styles';
import { ChordStrip, PillStat, SessionDots } from './ChordQuiz.ResultsParts';

interface ChordQuizResultsProps {
  questions: QuizQuestion[];
  attempts: ChordQuizAttemptInput[];
  score: number;
  submitState: 'idle' | 'submitting' | 'saved' | 'error';
  submitError: string | null;
  onRestart: () => void;
  /** Where "Continue" goes: the skills hub, or the drill's assignment. */
  continueHref: string;
  /** When set (a drill), the primary action reads "Back to assignment". */
  backHref?: string;
  /** Day streak before this session, and whether this session started today's. */
  streakBefore: number;
  isFirstToday: boolean;
  /** The session ended early because every heart was lost. */
  isOutOfHearts?: boolean;
}

/** Design v2 3b end-of-session summary: accuracy hero, stats, right/missed chords, per-question dots. */
export function ChordQuizResults({
  questions,
  attempts,
  score,
  submitState,
  submitError,
  onRestart,
  continueHref,
  backHref,
  streakBefore,
  isFirstToday,
  isOutOfHearts = false,
}: ChordQuizResultsProps) {
  const t = useTranslations('Skills');
  const format = useFormatter();
  const answered = questions.slice(0, attempts.length);
  const total = answered.length;
  const pct = total ? Math.round((score / total) * 100) : 0;
  const right = answered.filter((_, i) => attempts[i]?.is_correct);
  const missed = answered.filter((_, i) => !attempts[i]?.is_correct);
  const streakAfter = isFirstToday ? streakBefore + 1 : streakBefore;
  const times = attempts
    .map((a) => a.response_time_ms)
    .filter((ms): ms is number => typeof ms === 'number');
  const avg = times.length
    ? `${format.number(times.reduce((s, ms) => s + ms, 0) / times.length / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
    : '—';
  const verdict = t(verdictKey(score, total, isOutOfHearts));

  return (
    <div className="mx-auto flex max-w-[720px] flex-col gap-5">
      <div className="pb-2 text-center">
        <p className={cn(ROUND_EYEBROW, 'mb-2')}>{t('summaryEyebrow')}</p>
        <p
          className={cn(
            ROUND_SERIF,
            'text-[88px] leading-none font-bold tracking-[-0.03em] text-[var(--gold-2)] tabular-nums md:text-[140px]'
          )}
        >
          {pct}
          <span className="text-[0.36em] font-normal text-[var(--ink-4)]">%</span>
        </p>
        <p className="mt-1.5 font-[family-name:var(--mono)] text-[13px] text-[var(--ink-3)]">
          {t('summaryCorrectOf', { correct: score, total })}
        </p>
        <p className="mt-1 text-[13px] text-[var(--ink-3)]">{verdict}</p>
      </div>

      <SessionDots title={t('summaryThisSession')} questions={answered} attempts={attempts} />

      <div className="grid grid-cols-3 gap-3">
        <PillStat
          isAccent
          icon={<Zap size={16} />}
          value={`+${xpFor(score)}`}
          label={t('summaryXp')}
        />
        <PillStat
          isAccent
          icon={<Flame size={16} />}
          value={String(streakAfter)}
          label={t('summaryStreak')}
          sub={
            isFirstToday ? t('summaryStreakFrom', { count: streakBefore }) : t('summaryStreakKept')
          }
        />
        <PillStat icon={<Clock size={16} />} value={avg} label={t('summaryAvg')} />
      </div>

      {right.length > 0 && (
        <ChordStrip isUp title={t('summaryGotRight')} sub={t('summaryGotRightSub')} items={right} />
      )}
      {missed.length > 0 && (
        <ChordStrip
          isUp={false}
          title={t('summaryNeedWork')}
          sub={t('summaryNeedWorkSub')}
          items={missed}
        />
      )}

      <div
        role="status"
        aria-live="polite"
        className={cn(
          'text-center text-xs',
          submitState === 'error' ? 'text-[var(--danger)]' : 'text-[var(--ink-4)]'
        )}
      >
        {submitState === 'submitting' && t('resultsSaving')}
        {submitState === 'saved' && t('resultsSaved')}
        {submitState === 'error' &&
          (submitError
            ? t('resultsSaveErrorWithDetail', { error: submitError })
            : t('resultsSaveErrorGeneric'))}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Button type="button" variant="outline" size="lg" onClick={onRestart}>
          <RotateCcw size={15} /> {t('resultsPlayAgainButton')}
        </Button>
        <Link href={continueHref} className={buttonVariants({ size: 'lg' })}>
          {backHref ? t('resultsBackToAssignmentButton') : t('summaryContinue')}{' '}
          <ArrowRight size={15} />
        </Link>
      </div>
    </div>
  );
}
