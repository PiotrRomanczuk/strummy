'use client';

import { useTranslations } from 'next-intl';

import type { TeacherStudioData } from '@/types/onboarding';
import { OnbField, OnbHeader, OnbInput, OnbQuestion } from '../onboarding.shared';
import { Chip } from '../Onboarding.Controls';
import { GUITAR_OPTIONS } from '../onboarding.constants';

type Props = {
  eyebrow: string;
  teacher: TeacherStudioData;
  onChange: <K extends keyof TeacherStudioData>(key: K, value: TeacherStudioData[K]) => void;
  onToggleGuitar: (guitar: string) => void;
};

/** Design v2 2b: name (required), main instrument, years teaching and the instruments they own. */
export const StepAbout = ({ eyebrow, teacher, onChange, onToggleGuitar }: Props) => {
  const t = useTranslations('Onboarding');
  return (
    <div>
      <OnbHeader eyebrow={eyebrow} title={t('about.title')} sub={t('about.sub')} />

      <div className="grid gap-x-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <OnbField label={t('about.nameLabel')} hint={t('about.required')}>
            <OnbInput
              aria-label={t('about.nameLabel')}
              value={teacher.displayName}
              placeholder={t('about.namePlaceholder')}
              onChange={(e) => onChange('displayName', e.target.value)}
            />
          </OnbField>
        </div>
        <OnbField label={t('about.instrumentLabel')}>
          <OnbInput
            aria-label={t('about.instrumentLabel')}
            value={teacher.instrument}
            placeholder={t('about.instrumentDefault')}
            onChange={(e) => onChange('instrument', e.target.value)}
          />
        </OnbField>
        <OnbField label={t('about.yearsLabel')} hint={t('about.optional')}>
          <OnbInput
            aria-label={t('about.yearsLabel')}
            value={teacher.yearsExperience}
            inputMode="numeric"
            placeholder={t('about.yearsPlaceholder')}
            onChange={(e) => onChange('yearsExperience', e.target.value.replace(/[^0-9]/g, ''))}
          />
        </OnbField>
      </div>

      {/* What you own, as opposed to `teaches` (styles you take students for)
          on the studio step. Both are kept: a teacher can own an electric and
          still only take classical students. */}
      <OnbQuestion label={t('about.guitarsLabel')} hint={t('about.guitarsHint')} />
      <div data-testid="teacher-guitars" className="flex flex-wrap gap-2">
        {GUITAR_OPTIONS.map((guitar) => (
          <Chip
            key={guitar.key}
            label={t(`guitars.${guitar.key}`)}
            active={teacher.guitars.includes(guitar.key)}
            onClick={() => onToggleGuitar(guitar.key)}
          />
        ))}
      </div>
    </div>
  );
};
