import Link from 'next/link';
import type { MouseEvent } from 'react';
import { Flame, Heart, X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { ROUND_FOCUS } from './chord-quiz.styles';

type Props = {
  closeHref: string;
  closeLabel: string;
  onClose?: (event: MouseEvent) => void;
  progress: number;
  /** Hearts left; omit in a teacher's drill (no hearts there). */
  hearts?: number;
  heartsLabel?: string;
  streak: number;
  streakLabel: string;
};

const COUNTER =
  'inline-flex items-center gap-1.5 text-sm font-semibold tabular-nums text-[var(--ink)]';

/** Quiz top bar (design v2 3a): close · session progress · hearts (free play) · day streak. */
export const ChordQuizTopBar = ({
  closeHref,
  closeLabel,
  onClose,
  progress,
  hearts,
  heartsLabel,
  streak,
  streakLabel,
}: Props) => (
  <header className="flex items-center gap-3 border-b border-[var(--rule)] px-4 py-3 md:px-10 md:pt-6 md:pb-5">
    <Link
      href={closeHref}
      onClick={onClose}
      aria-label={closeLabel}
      className={cn(
        '-ml-2 grid size-11 place-items-center rounded-lg text-[var(--ink-3)] hover:bg-[var(--rule-2)] md:size-9',
        ROUND_FOCUS
      )}
    >
      <X size={20} />
    </Link>
    <div
      role="progressbar"
      aria-label={closeLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress)}
      className="mx-2 h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--rule-2)]"
    >
      <div
        className="h-full rounded-full bg-[var(--gold)] transition-[width] duration-300"
        style={{ width: `${progress}%` }}
      />
    </div>
    {hearts !== undefined && (
      <span
        className={COUNTER}
        aria-label={heartsLabel}
        title={heartsLabel}
        data-testid="quiz-hearts"
      >
        <Heart size={20} className="fill-[var(--danger)] text-[var(--danger)]" strokeWidth={0} />{' '}
        {hearts}
      </span>
    )}
    <span className={cn(COUNTER, 'ml-2')} aria-label={streakLabel} title={streakLabel}>
      <Flame size={20} className="fill-[var(--gold)] text-[var(--gold)]" strokeWidth={0} /> {streak}
    </span>
  </header>
);
