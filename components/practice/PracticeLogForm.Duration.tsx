'use client';

import { useTranslations } from 'next-intl';

import { FieldMessage, Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { DURATION_PRESETS } from '@/schemas/PracticeSessionSchema';
import { cn } from '@/lib/utils';

import { MAX_DURATION, MIN_DURATION } from './practice-form.helpers';

type Props = {
  value: number | '';
  onChange: (value: number | '') => void;
  hasError: boolean;
};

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
          <button
            key={preset}
            type="button"
            aria-pressed={value === preset}
            onClick={() => onChange(preset)}
            className={cn(
              'ui-tap rounded-md border px-3 py-1.5 text-[12.5px] transition-colors max-md:min-h-11',
              value === preset
                ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:border-[var(--gold)]'
            )}
          >
            {preset}
          </button>
        ))}
        <Input
          type="number"
          min={MIN_DURATION}
          max={MAX_DURATION}
          inputMode="numeric"
          aria-label={t('customDurationAriaLabel')}
          aria-invalid={hasError || undefined}
          aria-describedby={hasError ? 'practice-duration-error' : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          placeholder={t('customDurationPlaceholder')}
          className="h-9 w-20 max-md:h-11"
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
