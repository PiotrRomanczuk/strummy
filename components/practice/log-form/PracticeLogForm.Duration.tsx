'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { FieldMessage, Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DURATION_PRESETS } from '@/schemas/PracticeSessionSchema';

import { MAX_DURATION, MIN_DURATION } from './practice-form.helpers';

type Props = {
  value: number | '';
  onChange: (value: number | '') => void;
  hasError: boolean;
};

const isPreset = (v: number | ''): boolean =>
  (DURATION_PRESETS as readonly number[]).includes(v as number);

/** Duration chips (10-60) plus a custom minutes field; the error sits under the field. */
export const PracticeLogFormDuration = ({ value, onChange, hasError }: Props) => {
  const t = useTranslations('Practice');
  // What was typed, kept apart from the value: typing 100 passes through 10,
  // a preset, which must not empty the field (#1581 review). The text shows
  // while it is the form's value; a chip or the reset after saving wins.
  const [typed, setTyped] = useState('');
  const shown =
    typed !== '' && Number(typed) === value ? typed : isPreset(value) ? '' : String(value);

  return (
    <div className="grid gap-2">
      <Label id="practice-duration-label">{t('durationLabel')}</Label>
      <div
        role="group"
        aria-labelledby="practice-duration-label"
        className="flex flex-wrap gap-1.5"
      >
        {DURATION_PRESETS.map((preset) => (
          <Button
            key={preset}
            type="button"
            size="sm"
            variant={value === preset ? 'default' : 'outline'}
            aria-pressed={value === preset}
            onClick={() => {
              setTyped('');
              onChange(preset);
            }}
          >
            {preset}
          </Button>
        ))}
        <Input
          type="number"
          min={MIN_DURATION}
          max={MAX_DURATION}
          inputMode="numeric"
          aria-label={t('customDurationAriaLabel')}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? 'practice-duration-error' : undefined}
          value={shown}
          onChange={(e) => {
            setTyped(e.target.value);
            onChange(e.target.value === '' ? '' : Number(e.target.value));
          }}
          placeholder={t('customDurationPlaceholder')}
          className="h-9 w-24 max-md:h-11"
        />
      </div>
      {hasError && (
        <FieldMessage id="practice-duration-error" tone="error" role="alert" className="mt-0">
          {t('durationError')}
        </FieldMessage>
      )}
    </div>
  );
};
