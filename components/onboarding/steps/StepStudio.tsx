'use client';

import { useTranslations } from 'next-intl';

import type { TeacherStudioData } from '@/types/onboarding';
import { OnbField, OnbHeader, OnbInput, OnbQuestion, OnbSelect } from '../onboarding.shared';
import { Chip, SegmentTile } from '../Onboarding.Controls';
import {
  LESSON_LENGTHS,
  TEACHES_OPTIONS,
  TIMEZONE_OPTIONS,
  timezoneKey,
} from '../onboarding.constants';
import { StudioPreview } from './StepStudio.Preview';

type Props = {
  eyebrow: string;
  teacher: TeacherStudioData;
  onChange: <K extends keyof TeacherStudioData>(key: K, value: TeacherStudioData[K]) => void;
  onToggleTeaches: (item: string) => void;
};

/** Design v2 2c: studio identity, what is taught and the lesson length, with a live card beside it. */
export const StepStudio = ({ eyebrow, teacher, onChange, onToggleTeaches }: Props) => {
  const t = useTranslations('Onboarding');
  return (
    <div>
      <OnbHeader eyebrow={eyebrow} title={t('studio.title')} sub={t('studio.sub')} />

      <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_250px]">
        <div>
          <div className="grid gap-x-3.5 sm:grid-cols-2">
            <OnbField label={t('studio.nameLabel')} hint={t('studio.required')}>
              <OnbInput
                aria-label={t('studio.nameLabel')}
                value={teacher.studioName}
                placeholder={t('studio.namePlaceholder')}
                onChange={(e) => onChange('studioName', e.target.value)}
              />
            </OnbField>
            <OnbField label={t('studio.taglineLabel')} hint={t('studio.optional')}>
              <OnbInput
                aria-label={t('studio.taglineLabel')}
                value={teacher.tagline}
                placeholder={t('studio.taglinePlaceholder')}
                onChange={(e) => onChange('tagline', e.target.value)}
              />
            </OnbField>
            <OnbField label={t('studio.cityLabel')}>
              <OnbInput
                aria-label={t('studio.cityLabel')}
                value={teacher.city}
                placeholder={t('studio.cityPlaceholder')}
                onChange={(e) => onChange('city', e.target.value)}
              />
            </OnbField>
            <OnbField label={t('studio.timezoneLabel')}>
              <OnbSelect
                aria-label={t('studio.timezoneLabel')}
                value={teacher.timezone}
                onChange={(e) => onChange('timezone', e.target.value)}
              >
                {TIMEZONE_OPTIONS.map((zone) => (
                  <option key={zone} value={zone}>
                    {t(`timezones.${timezoneKey(zone)}`)}
                  </option>
                ))}
              </OnbSelect>
            </OnbField>
          </div>

          <OnbQuestion label={t('studio.teachesLabel')} hint={t('studio.teachesHint')} />
          <div className="flex flex-wrap gap-2">
            {TEACHES_OPTIONS.map((item) => (
              <Chip
                key={item}
                label={t(`teaches.${item}`)}
                active={teacher.teaches.includes(item)}
                onClick={() => onToggleTeaches(item)}
              />
            ))}
          </div>

          <OnbQuestion label={t('studio.lengthLabel')} />
          <div className="grid grid-cols-4 gap-2">
            {LESSON_LENGTHS.map((minutes) => (
              <SegmentTile
                key={minutes}
                value={minutes}
                unit={t('studio.minutesUnit')}
                active={teacher.defaultLessonMinutes === minutes}
                onClick={() => onChange('defaultLessonMinutes', minutes)}
              />
            ))}
          </div>
        </div>

        <StudioPreview teacher={teacher} />
      </div>
    </div>
  );
};
