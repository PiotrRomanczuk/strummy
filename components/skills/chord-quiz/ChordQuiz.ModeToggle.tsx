import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';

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
        <Button
          key={m}
          type="button"
          size="sm"
          variant={mode === m ? 'default' : 'outline'}
          onClick={() => onChange(m)}
          aria-pressed={mode === m}
          className="rounded-full"
        >
          {m === 'random' ? t('quizModeRandom') : t('quizModeReviewCount', { count: dueCount })}
        </Button>
      ))}
    </div>
  );
}
