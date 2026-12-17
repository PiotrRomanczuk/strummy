import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowRight, Clock, Flame } from 'lucide-react';

import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { QUIZ_CARD, QUIZ_EYEBROW, QUIZ_GOLD_WASH, QUIZ_SERIF } from './quiz-home.styles';

/*
 * Style objects kept for `QuizHistory.tsx`, which still spreads them into `style`.
 * The history rebuild (#2876) moves it to the classes in `quiz-home.styles.ts`.
 */
export const quizEyebrow = {
  fontFamily: 'var(--mono)',
  fontSize: 11,
  textTransform: 'uppercase',
  letterSpacing: '.12em',
  color: 'var(--ink-4)',
} as const;

export const quizCard = {
  border: '1px solid var(--rule)',
  borderRadius: 12,
  background: 'var(--card)',
} as const;

/** Gold bar; `share` is 0–1 (the width is the one runtime value). */
export const QuizBar = ({
  share,
  label,
  className,
}: {
  share: number;
  label: string;
  className?: string;
}) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(share * 100)}
    className={cn('h-1 overflow-hidden rounded-full bg-[var(--rule-2)]', className)}
  >
    <div
      className="h-full rounded-full bg-[var(--gold)]"
      style={{ width: `${Math.min(1, share) * 100}%` }}
    />
  </div>
);

type StatProps = {
  icon: ReactNode;
  label: string;
  value: string;
  sub: string;
  /** 0–1; draws a thin progress bar under the value. */
  progress?: number;
  isAccent?: boolean;
  className?: string;
};

/** Quiz home stat tile: icon chip + label, big serif value, small sub line. */
export const QuizStatTile = ({
  icon,
  label,
  value,
  sub,
  progress,
  isAccent = false,
  className,
}: StatProps) => (
  <div className={cn(QUIZ_CARD, 'p-4', isAccent && QUIZ_GOLD_WASH, className)}>
    <div className="mb-2 flex items-center gap-2">
      <span
        className={cn(
          'grid size-7 place-items-center rounded-lg',
          isAccent
            ? 'bg-[var(--gold)]/20 text-[var(--gold-2)]'
            : 'bg-[var(--rule-2)] text-[var(--ink-3)]'
        )}
      >
        {icon}
      </span>
      <span className={QUIZ_EYEBROW}>{label}</span>
    </div>
    <div className={cn(QUIZ_SERIF, 'text-[26px] leading-none font-semibold tabular-nums')}>
      {value}
    </div>
    {/* Named by the tile's own label (#3756). */}
    {progress != null && <QuizBar share={progress} label={label} className="mt-2" />}
    <div className="mt-1.5 text-[11px] text-[var(--ink-4)]">{sub}</div>
  </div>
);

/** Amber streak badge: fire + "Seria: N dni". */
export const QuizStreakBadge = ({ label }: { label: string }) => (
  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--gold-dim)] bg-[var(--gold-tint)] px-2.5 py-1 text-[13px] font-semibold whitespace-nowrap text-[var(--gold-2)]">
    <Flame size={14} fill="currentColor" strokeWidth={0} aria-hidden />
    {label}
  </span>
);

type ModeProps = {
  href: string;
  title: string;
  desc?: string;
  time: string;
  start: string;
  isPrimary?: boolean;
};

/** Quiz mode card; the primary one carries a gold wash and the filled button. */
export const QuizModeCard = ({ href, title, desc, time, start, isPrimary = false }: ModeProps) => (
  <Link
    href={href}
    className={cn(
      QUIZ_CARD,
      'ui-quick-action flex flex-col gap-4 p-5 text-inherit no-underline',
      isPrimary && QUIZ_GOLD_WASH
    )}
  >
    <div>
      <div className={cn(QUIZ_SERIF, 'text-lg font-semibold')}>{title}</div>
      {desc && <div className="mt-0.5 text-[13px] text-[var(--ink-3)]">{desc}</div>}
    </div>
    <div className="flex items-center justify-between gap-3">
      <span className="inline-flex items-center gap-1.5 font-[family-name:var(--mono)] text-xs text-[var(--ink-3)]">
        <Clock size={12} aria-hidden /> {time}
      </span>
      <span
        className={buttonVariants({ size: 'sm', variant: isPrimary ? 'default' : 'secondary' })}
      >
        {start} <ArrowRight size={14} aria-hidden />
      </span>
    </div>
  </Link>
);
