'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from './Field';

const toNumberOrNull = (value: string): number | null => {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

type Props = {
  capoFret: number | null;
  tempo: number | null;
  timeSignature: number | null;
  releaseYear: number | null;
  onCapoFret: (v: number | null) => void;
  onTempo: (v: number | null) => void;
  onTimeSignature: (v: number | null) => void;
  onReleaseYear: (v: number | null) => void;
};

/** Section III · Musical, first row — capo stepper, tempo, meter, release year. */
export const SongFormFieldsDetails = (p: Props) => {
  const t = useTranslations('Songs');
  const numberField = (
    name: string,
    value: number | null,
    onChange: (v: number | null) => void,
    placeholder: string,
    range: [number, number]
  ) => (
    <Input
      name={name}
      type="number"
      min={range[0]}
      max={range[1]}
      placeholder={placeholder}
      className="font-mono"
      value={value ?? ''}
      onChange={(e) => onChange(toNumberOrNull(e.target.value))}
    />
  );

  return (
    <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
      <Field label={t('formLabelCapoFret')} hint="0–20">
        <input type="hidden" name="capo_fret" value={p.capoFret ?? ''} />
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            className="ui-tap"
            aria-label={t('formDecreaseCapoFretAria')}
            onClick={() => p.onCapoFret(Math.max(0, (p.capoFret ?? 0) - 1))}
          >
            −
          </Button>
          <div
            aria-live="polite"
            className="min-h-11 flex-1 content-center rounded-lg border border-input bg-background text-center font-mono text-base"
          >
            {p.capoFret ?? 0}
          </div>
          <Button
            type="button"
            variant="secondary"
            size="icon-sm"
            className="ui-tap"
            aria-label={t('formIncreaseCapoFretAria')}
            onClick={() => p.onCapoFret(Math.min(20, (p.capoFret ?? 0) + 1))}
          >
            +
          </Button>
        </div>
      </Field>
      <Field label={t('formLabelTempo')}>
        {numberField('tempo', p.tempo, p.onTempo, '120', [0, 300])}
      </Field>
      <Field label={t('formLabelTimeSignature')}>
        {numberField('time_signature', p.timeSignature, p.onTimeSignature, '4', [1, 16])}
      </Field>
      <Field label={t('formLabelReleaseYear')}>
        {numberField('release_year', p.releaseYear, p.onReleaseYear, '2024', [1500, 2100])}
      </Field>
    </div>
  );
};
