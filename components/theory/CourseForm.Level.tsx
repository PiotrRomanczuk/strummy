'use client';

import { useTranslations } from 'next-intl';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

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
          <button
            key={level}
            type="button"
            role="radio"
            aria-checked={value === level}
            onClick={() => onChange(level)}
            className={cn(
              'min-h-11 rounded-md px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25',
              value === level
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {t(key)}
          </button>
        ))}
      </div>
    </div>
  );
}
