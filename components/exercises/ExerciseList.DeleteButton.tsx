'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { deleteSongExercise } from '@/app/actions/song-exercises';
import { Button } from '@/components/ui/button';

/**
 * Removes an exercise after a confirmation in the row: "Delete this exercise?" with a red "Delete" and "Cancel".
 * A failure is said next to the row and keeps it; a success is reported through `onDeleted`, because this row is
 * gone once the list refreshes.
 */
export const ExerciseDeleteButton = ({
  exerciseId,
  name,
  onDeleted,
}: {
  exerciseId: string;
  name: string;
  onDeleted: (name: string) => void;
}) => {
  const t = useTranslations('Exercises');
  const router = useRouter();
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy' | 'failed'>('idle');

  const remove = async () => {
    setStep('busy');
    const result = await deleteSongExercise(exerciseId).catch(() => ({ error: 'failed' as const }));
    if ('error' in result) return setStep('failed');
    onDeleted(name);
    router.refresh();
  };

  if (step === 'idle')
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => setStep('confirm')}
        aria-label={t('deleteNamed', { name })}
      >
        {t('delete')}
      </Button>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[13px] text-[var(--ink-2)]">{t('confirmPrompt')}</span>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        loading={step === 'busy'}
        onClick={remove}
      >
        {t('confirmDelete')}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={step === 'busy'}
        onClick={() => setStep('idle')}
      >
        {t('cancel')}
      </Button>
      {step === 'failed' && (
        <span role="alert" className="w-full text-[12.5px] text-[var(--danger)]">
          {t('deleteFailed')}
        </span>
      )}
    </div>
  );
};
