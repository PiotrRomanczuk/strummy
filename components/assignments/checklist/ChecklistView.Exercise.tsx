'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion';
import { levelLabel } from '@/components/shared/level-label.helpers';
import type { ChecklistExercise } from '@/lib/services/checklist-exercises';

type Props = {
  exercise: ChecklistExercise | undefined;
};

/** Collapsible exercise shown under a checklist item: level, tempo, the text
 * tab and a link to the song card. Lives outside the item's <Label>, so
 * opening it never ticks the checkbox. The trigger carries the exercise's
 * title, so several exercises in one list are told apart by a screen reader. */
export const ChecklistExerciseTab = ({ exercise }: Props) => {
  const t = useTranslations('Assignments');
  const tSongs = useTranslations('Songs');
  if (!exercise) return null;
  const tab = exercise.tabNotation?.trim() ? exercise.tabNotation : null;
  const meta = [
    levelLabel(exercise.level, tSongs),
    exercise.tempo ? t('checklistExerciseTempo', { tempo: exercise.tempo }) : '',
  ].filter(Boolean);

  return (
    <Accordion type="single" collapsible className="ml-7">
      <AccordionItem value={exercise.id} className="border-b-0">
        <AccordionTrigger className="py-1 text-xs text-muted-foreground max-md:min-h-11">
          {t('checklistExerciseShow', { title: exercise.title })}
        </AccordionTrigger>
        <AccordionContent className="flex flex-col gap-2 pb-2">
          {meta.length > 0 && (
            <p className="font-mono text-xs text-muted-foreground">{meta.join(' · ')}</p>
          )}
          {tab && (
            <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs leading-snug">
              {tab}
            </pre>
          )}
          <Link
            href={`/dashboard/songs/${exercise.id}`}
            className="text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            {t('checklistExerciseOpen')}
          </Link>
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
};
