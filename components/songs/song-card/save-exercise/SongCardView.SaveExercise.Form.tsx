'use client';

import { useTranslations } from 'next-intl';

import FormAlert from '@/components/shared/FormAlert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { EXERCISE_KINDS, EXERCISE_NAME_MAX, EXERCISE_NOTE_MAX } from '@/schemas/SongExerciseSchema';

import { groupClass } from '../SongCardView.Tempo';
import type { useSaveExercise } from './useSaveExercise';

const fieldLabel = 'font-mono text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)]';

/** The fields of "Save as exercise" (design v2 2b): name, kind as a segmented choice, note, and the outcome. */
export const SaveExerciseForm = ({ form }: { form: ReturnType<typeof useSaveExercise> }) => {
  const t = useTranslations('SongCard');
  const message = { duplicate: 'exerciseDuplicate', failed: 'exerciseFailed' }[
    form.status as 'duplicate' | 'failed'
  ];

  return (
    <div className="grid gap-4">
      <div className="grid gap-1.5">
        <Label
          htmlFor="exercise-name"
          className={`${fieldLabel} after:ml-0.5 after:text-[var(--danger)] after:content-['*']`}
        >
          {t('exerciseName')}
        </Label>
        <Input
          id="exercise-name"
          value={form.name}
          maxLength={EXERCISE_NAME_MAX}
          aria-invalid={form.status === 'duplicate' || undefined}
          onChange={(event) => form.setName(event.target.value)}
        />
      </div>
      <div className="grid gap-1.5" role="group" aria-label={t('exerciseKind')}>
        <Label className={fieldLabel}>{t('exerciseKind')}</Label>
        <div className={`${groupClass} flex-wrap self-start justify-self-start`}>
          {EXERCISE_KINDS.map((kind) => (
            <Button
              key={kind}
              type="button"
              variant="segment"
              size="segment"
              aria-pressed={form.kind === kind}
              onClick={() => form.setKind(kind)}
            >
              {t(`exerciseKinds.${kind}`)}
            </Button>
          ))}
        </div>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="exercise-note" className={fieldLabel}>
          {t('exerciseNote')}
        </Label>
        <Textarea
          id="exercise-note"
          value={form.note}
          maxLength={EXERCISE_NOTE_MAX}
          placeholder={t('exerciseNotePlaceholder')}
          onChange={(event) => form.setNote(event.target.value)}
        />
      </div>
      {form.status === 'saved' && <FormAlert type="success" message={t('exerciseSaved')} />}
      {message && <FormAlert type="error" message={t(message)} />}
    </div>
  );
};
