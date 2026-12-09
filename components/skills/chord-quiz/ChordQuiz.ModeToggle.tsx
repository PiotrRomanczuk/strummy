import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { ROUND_FOCUS } from './chord-quiz.styles';

export type QuizMode = 'random' | 'review';

interface Props {
  mode: QuizMode;
  dueCount: number;
  onChange: (mode: QuizMode) => void;
}

/** "Losowo / Powtórka (N do powtórki)" — hidden in a teacher's drill and on the summary. */
export function ChordQuizModeToggle({ mode, dueCount, onChange }: Props) {
  const t = useTranslations('Skills');
  return (
    <div className="mb-6 flex flex-wrap gap-1.5">
      {(['random', 'review'] as const).map((m) => (
        <button
          key={m}
          type="button"
          onClick={() => onChange(m)}
          aria-pressed={mode === m}
          className={cn(
            'min-h-11 rounded-full border px-3 text-xs md:min-h-8',
            ROUND_FOCUS,
            mode === m
              ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
              : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:border-[var(--gold)]'
          )}
        >
          {m === 'random' ? t('quizModeRandom') : t('quizModeReviewCount', { count: dueCount })}
        </button>
      ))}
    </div>
  );
}
