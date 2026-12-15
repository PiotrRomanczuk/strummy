'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const SUGGESTED_PROMPT_KEYS = [
  'suggestedPromptCreatePracticePlan',
  'suggestedPromptExplainMusicTheory',
  'suggestedPromptSongRecommendations',
  'suggestedPromptChordProgressions',
  'suggestedPromptPracticeRoutine',
] as const;

interface SuggestedPromptsProps {
  onSelect: (prompt: string) => void;
  isDisabled?: boolean;
  className?: string;
}

export function SuggestedPrompts({ onSelect, isDisabled, className }: SuggestedPromptsProps) {
  const t = useTranslations('AI');

  return (
    <section
      // Wraps rather than scrolls: the row did scroll, but with the scrollbar
      // hidden the last chip just looked clipped with no affordance. There are
      // only a handful of prompts, so wrapping shows them all.
      className={cn('flex flex-wrap gap-2 pb-1', className)}
    >
      {SUGGESTED_PROMPT_KEYS.map((key, index) => {
        const prompt = t(key);
        return (
          <Button
            key={key}
            type="button"
            variant="outline"
            size="sm"
            data-testid={`ai-suggested-prompt-${index}`}
            onClick={() => onSelect(prompt)}
            disabled={isDisabled}
            className="rounded-full px-4 font-normal text-[var(--ink-2)] hover:bg-[var(--rule-2)]"
          >
            {prompt}
          </Button>
        );
      })}
    </section>
  );
}
