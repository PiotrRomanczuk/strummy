import type { ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';

import { cn } from '@/lib/utils';
import { type ChordQuizAttemptInput } from '@/schemas/ChordQuizAttemptSchema';
import { ChordDiagram } from './ChordDiagram';
import { type QuizQuestion } from './chord-quiz.helpers';
import { ROUND_CARD, ROUND_EYEBROW, ROUND_SERIF } from './chord-quiz.styles';

export const PillStat = ({
  icon,
  value,
  label,
  isAccent,
  sub,
}: {
  icon: ReactNode;
  value: string;
  label: string;
  isAccent?: boolean;
  sub?: string;
}) => (
  <div className={cn(ROUND_CARD, 'p-3 text-center md:p-4')}>
    <div
      className={cn(
        'mb-2 flex justify-center',
        isAccent ? 'text-[var(--gold-2)]' : 'text-[var(--ink)]'
      )}
    >
      {icon}
    </div>
    <div
      className={cn(
        ROUND_SERIF,
        'text-2xl leading-none font-semibold md:text-[26px]',
        isAccent ? 'text-[var(--gold-2)]' : 'text-[var(--ink)]'
      )}
    >
      {value}
    </div>
    <div className="mt-1.5 text-[11px] tracking-[0.1em] text-[var(--ink-4)] uppercase">{label}</div>
    {sub && <div className="mt-0.5 text-[11px] text-[var(--ink-4)]">{sub}</div>}
  </div>
);

export const ChordStrip = ({
  isUp,
  title,
  sub,
  items,
}: {
  isUp: boolean;
  title: string;
  sub: string;
  items: QuizQuestion[];
}) => (
  <div className={cn(ROUND_CARD, 'p-4')}>
    <div className="mb-3 flex items-center gap-2">
      <span
        className={cn(
          'grid size-6 place-items-center rounded-md',
          isUp
            ? 'bg-[var(--success)]/15 text-[var(--success)]'
            : 'bg-[var(--danger)]/15 text-[var(--danger)]'
        )}
      >
        {isUp ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
      </span>
      <h2 className={cn(ROUND_SERIF, 'text-[15px] font-semibold')}>{title}</h2>
      <span className="ml-auto text-right text-xs text-[var(--ink-4)]">{sub}</span>
    </div>
    <ul className="flex gap-2 overflow-x-auto">
      {items.map((q) => (
        <li
          key={q.voicing.id}
          className="flex-none rounded-lg border border-[var(--rule)] bg-[var(--rule-2)] p-1.5 text-center"
        >
          <ChordDiagram voicing={q.voicing} size="xs" hideName tokens="strummy" />
          <div className={cn(ROUND_SERIF, 'mt-1 text-xs font-semibold')}>{q.voicing.name}</div>
        </li>
      ))}
    </ul>
  </div>
);

/** One square per answered question, green when right, red when missed. */
export const SessionDots = ({
  title,
  questions,
  attempts,
}: {
  title: string;
  questions: QuizQuestion[];
  attempts: ChordQuizAttemptInput[];
}) => (
  <div className={cn(ROUND_CARD, 'p-4')}>
    <p className={cn(ROUND_EYEBROW, 'mb-3')}>{title}</p>
    <div className="flex gap-1.5">
      {questions.map((q, i) => (
        <div
          key={`${q.voicing.id}-${i}`}
          title={q.voicing.name}
          className={cn(
            'grid h-8 flex-1 place-items-center rounded-md border font-[family-name:var(--mono)] text-[11px]',
            attempts[i]?.is_correct
              ? 'border-[var(--success)]/25 bg-[var(--success)]/15 text-[var(--success)]'
              : 'border-[var(--danger)]/25 bg-[var(--danger)]/15 text-[var(--danger)]'
          )}
        >
          {i + 1}
        </div>
      ))}
    </div>
  </div>
);
