'use client';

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
            onClick={() => onChange(preset)}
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
          value={isPreset(value) ? '' : value}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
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
