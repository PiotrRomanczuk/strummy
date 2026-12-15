'use client';

import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const LEVELS = [
  ['beginner', 'levelBeginner'],
  ['intermediate', 'levelIntermediate'],
  ['advanced', 'levelAdvanced'],
] as const;

interface LevelPickerProps {
  value: string;
  onChange: (level: string) => void;
}

/** Three-way segmented control for the course level (design v2 3a). */
export function CourseLevelPicker({ value, onChange }: LevelPickerProps) {
  const t = useTranslations('Theory');

  return (
    <div className="space-y-1.5">
      <Label id="course-level-label">{t('courseFormDifficultyLevelLabel')}</Label>
      <div
        role="radiogroup"
        aria-labelledby="course-level-label"
        className="grid grid-cols-1 gap-1 rounded-lg border border-border bg-muted/40 p-1 sm:grid-cols-3"
      >
        {LEVELS.map(([level, key]) => (
          <Button
            key={level}
            type="button"
            role="radio"
            variant={value === level ? 'secondary' : 'ghost'}
            aria-checked={value === level}
            onClick={() => onChange(level)}
            className="min-h-11"
          >
            {t(key)}
          </Button>
        ))}
      </div>
    </div>
  );
}
