'use client';

import { useTranslations } from 'next-intl';

import { FieldMessage, Label } from '@/components/ui/label';
import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

type Props = {
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
};

/** Teacher-facing chord-drill authoring (ASG-4): toggle which chords to quiz. */
export const ChordDrillEditor = ({ selected, onChange, disabled }: Props) => {
  const t = useTranslations('Assignments');
  return (
    <div className="mt-4 flex flex-col gap-1.5">
      <Label variant="field">{t('chordDrillLabel')}</Label>
      <FieldMessage className="mt-0">{t('chordDrillHint')}</FieldMessage>
      <ToggleGroup
        type="multiple"
        variant="chip"
        aria-label={t('chordDrillLabel')}
        value={selected}
        disabled={disabled}
        onValueChange={onChange}
      >
        {CHORD_VOICINGS.map((v) => (
          <ToggleGroupItem key={v.id} value={v.id}>
            {v.name}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {selected.length > 0 && (
        <FieldMessage className="mt-0">
          {t('chordDrillSelectedCount', { count: selected.length })}
        </FieldMessage>
      )}
    </div>
  );
};
