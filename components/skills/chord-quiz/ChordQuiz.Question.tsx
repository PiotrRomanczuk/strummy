'use client';

import { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ChordDiagram } from './ChordDiagram';
import { type QuizQuestion } from './chord-quiz.helpers';
import {
  CHOICE_TONE,
  choiceTone,
  ROUND_CARD,
  ROUND_EYEBROW,
  ROUND_SERIF,
} from './chord-quiz.styles';

interface ChordQuizQuestionProps {
  question: QuizQuestion;
  questionNumber: number;
  totalQuestions: number;
  selected: string | null;
  /** True after the user has picked an answer; reveals correct/incorrect colors. */
  revealed: boolean;
  onSelect: (option: string) => void;
  onNext: () => void;
}

/**
 * Design v2 3a/3b in-quiz screen: the question and chord card on the left, four
 * keyed answers on the right (2×2 on phones, "next" pinned to the screen bottom).
 * Keys 1–4 pick, Enter moves on.
 */
export function ChordQuizQuestion({
  question,
  questionNumber,
  totalQuestions,
  selected,
  revealed,
  onSelect,
  onNext,
}: ChordQuizQuestionProps) {
  const t = useTranslations('Skills');
  const feedbackRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (revealed) feedbackRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [revealed]);
  const correct = question.voicing.name;
  const isRight = selected === correct;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      // Ctrl/Cmd/Alt + 1-4 switches browser tabs; it is not an answer.
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const idx = Number(e.key) - 1;
      if (!revealed && idx >= 0 && idx < question.options.length) onSelect(question.options[idx]);
      if (revealed && e.key === 'Enter') onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [revealed, question.options, onSelect, onNext]);

  return (
    <div className="grid gap-5 md:grid-cols-2 md:items-center md:gap-16">
      <div className="flex flex-col gap-6">
        <div>
          <p className={ROUND_EYEBROW}>
            {t('quizEyebrow', { current: questionNumber, total: totalQuestions })}
          </p>
          <ListPageHeader title={t('quizHeading')} />
        </div>
        <div className={cn(ROUND_CARD, 'relative grid place-items-center overflow-hidden p-7')}>
          <div
            aria-hidden="true"
            className="absolute -top-12 -right-12 size-40 rounded-full bg-[var(--gold-tint)] blur-2xl"
          />
          <div className="relative">
            <ChordDiagram voicing={question.voicing} size="lg" hideName tokens="strummy" />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <p className={cn(ROUND_EYEBROW, 'hidden md:block')}>{t('quizChooseOne')}</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
          {question.options.map((option, i) => {
            const tone = choiceTone(revealed, option === correct, selected === option);
            return (
              <Button
                key={option}
                type="button"
                variant="outline"
                data-testid="quiz-choice"
                disabled={revealed}
                onClick={() => onSelect(option)}
                aria-pressed={selected === option}
                className={cn(
                  'relative h-auto aspect-[1.6] w-full justify-center gap-4 rounded-xl p-2 text-left md:aspect-auto md:justify-start md:px-5 md:py-4',
                  CHOICE_TONE[tone],
                  !revealed && 'cursor-pointer'
                )}
              >
                <span
                  data-testid="quiz-key"
                  aria-hidden="true"
                  className="absolute top-2 left-2 font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)] md:static md:grid md:size-8 md:flex-none md:place-items-center md:rounded-md md:border md:border-[var(--rule)] md:bg-[var(--rule-2)] md:text-xs"
                >
                  {i + 1}
                </span>
                <span
                  className={cn(
                    ROUND_SERIF,
                    'text-[22px] font-medium tracking-[-0.01em]',
                    tone === 'good' && 'text-[var(--success)]',
                    tone === 'bad' && 'text-[var(--danger)]',
                    (tone === 'idle' || tone === 'dim') && 'text-[var(--ink)]'
                  )}
                >
                  {option}
                </span>
                <ChevronRight
                  className="ml-auto hidden text-[var(--ink-4)] md:block"
                  size={16}
                  aria-hidden="true"
                />
              </Button>
            );
          })}
        </div>

        {revealed && (
          <div className="mt-1.5 flex flex-col gap-2.5">
            <p
              ref={feedbackRef}
              role="status"
              className={cn(
                // On a phone "next" is pinned above the bottom nav and covered
                // the last answers (#3740): scroll the verdict clear of it.
                'scroll-mb-[calc(9rem+env(safe-area-inset-bottom))] text-[15px] font-medium',
                isRight ? 'text-[var(--success)]' : 'text-[var(--danger)]'
              )}
            >
              {isRight
                ? t('questionCorrectFeedback')
                : t('questionIncorrectFeedback', { answer: correct })}
            </p>
            <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-[var(--rule)] bg-[var(--ivory)] p-4 md:static md:z-auto md:border-0 md:bg-transparent md:p-0">
              <Button type="button" size="lg" className="w-full" onClick={onNext}>
                {questionNumber === totalQuestions
                  ? t('questionSeeResultsButton')
                  : t('questionNextButton')}
              </Button>
            </div>
            {/* Room under the content for the pinned bar, so nothing stays under it. */}
            <div aria-hidden="true" data-testid="quiz-bar-spacer" className="h-20 md:hidden" />
          </div>
        )}
      </div>
    </div>
  );
}
