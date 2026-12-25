'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { TEMPO_MAX, TEMPO_MIN } from '@/schemas/CommonSchema';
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
  /** The rejected values, by field name. */
  errors?: Partial<Record<string, string>>;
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
    label: string,
    value: number | null,
    onChange: (v: number | null) => void,
    placeholder: string,
    range: [number, number]
  ) => (
    <Field label={label} error={p.errors?.[name]} fieldId={name}>
      <Input
        id={name}
        name={name}
        type="number"
        min={range[0]}
        max={range[1]}
        placeholder={placeholder}
        className="font-mono"
        value={value ?? ''}
        onChange={(e) => onChange(toNumberOrNull(e.target.value))}
        aria-invalid={Boolean(p.errors?.[name]) || undefined}
        aria-describedby={p.errors?.[name] ? `error-${name}` : undefined}
      />
    </Field>
  );

  return (
    <div className="mb-4 grid grid-cols-2 gap-4 md:grid-cols-4">
      <Field label={t('formLabelCapoFret')} hint="0–20" error={p.errors?.capo_fret}>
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
      {numberField('tempo', t('formLabelTempo'), p.tempo, p.onTempo, '120', [TEMPO_MIN, TEMPO_MAX])}
      {numberField(
        'time_signature',
        t('formLabelTimeSignature'),
        p.timeSignature,
        p.onTimeSignature,
        '4',
        [1, 16]
      )}
      {numberField(
        'release_year',
        t('formLabelReleaseYear'),
        p.releaseYear,
        p.onReleaseYear,
        '2024',
        [1500, 2100]
      )}
    </div>
  );
};
