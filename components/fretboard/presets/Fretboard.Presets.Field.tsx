'use client';

import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';

export const PRESET_NAME_MAX = 60;

/** Label, input and the 0 / 60 counter of the preset name (design v2 1f). */
export const FretboardPresetsField = ({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) => {
  const t = useTranslations('Fretboard.presets');
  return (
    <div>
      <label
        htmlFor="fb-preset-name"
        className="font-[family-name:var(--mono)] text-[11px] tracking-[.14em] text-[var(--ink-4)] uppercase"
      >
        {t('nameLabel')}
      </label>
      <Input
        id="fb-preset-name"
        autoFocus
        data-testid="fb-preset-name"
        className="mt-1.5"
        placeholder={t('namePlaceholder')}
        value={value}
        maxLength={PRESET_NAME_MAX}
        onChange={(e) => onChange(e.target.value)}
      />
      <p
        data-testid="fb-preset-count"
        className="mt-1 text-right font-[family-name:var(--mono)] text-[11px] text-[var(--ink-4)]"
      >
        {t('count', { count: value.length, max: PRESET_NAME_MAX })}
      </p>
    </div>
  );
};
