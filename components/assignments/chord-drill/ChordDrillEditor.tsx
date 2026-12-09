'use client';

import { useTranslations } from 'next-intl';

import { FieldMessage, Label } from '@/components/ui/label';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { cn } from '@/lib/utils';

type Props = {
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
};

/** Teacher-facing chord-drill authoring (ASG-4): toggle which chords to quiz. */
export const ChordDrillEditor = ({ selected, onChange, disabled }: Props) => {
  const t = useTranslations('Assignments');
  const toggle = (id: string) =>
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);

  return (
    <div className="mt-4 flex flex-col gap-1.5">
      <Label variant="field">{t('chordDrillLabel')}</Label>
      <FieldMessage className="mt-0">{t('chordDrillHint')}</FieldMessage>
      <div className="flex flex-wrap gap-1.5">
        {CHORD_VOICINGS.map((v) => {
          const on = selected.includes(v.id);
          return (
            <button
              type="button"
              key={v.id}
              onClick={() => toggle(v.id)}
              disabled={disabled}
              aria-pressed={on}
              className={cn(
                'min-h-11 rounded-full border px-3 font-mono text-xs transition-colors md:min-h-8',
                on
                  ? 'border-foreground bg-foreground text-background dark:border-primary dark:bg-primary dark:text-primary-foreground'
                  : 'border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {v.name}
            </button>
          );
        })}
      </div>
      {selected.length > 0 && (
        <FieldMessage className="mt-0">
          {t('chordDrillSelectedCount', { count: selected.length })}
        </FieldMessage>
      )}
    </div>
  );
};
