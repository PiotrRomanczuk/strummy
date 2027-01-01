'use client';

import { useLocale, useTranslations } from 'next-intl';

import {
  LESSON_DAY_NUMBERS,
  LESSON_DURATIONS,
  type LessonDayNumber,
} from '@/schemas/StudentIntakeSchema';

import { StudentFormCard } from './student-form/StudentFormCard';
import { StudentSegmented } from './student-form/StudentSegmented';
import { StudentField, type StudentSectionProps } from './student-fields.shared';
import { fieldRow3Class, inputClass, monoInputClass } from './student-form/student-fields.styles';
import { lessonDayName } from './student-fields.helpers';

/** Card 3 — Recurring lesson: day, time (24 h), length (3 fields). */
export const StudentFieldsSchedule = ({ values, onChange }: StudentSectionProps) => {
  const t = useTranslations('Users');
  const locale = useLocale();
  const populated = [
    values.lessonDay ? String(values.lessonDay) : '',
    values.lessonTime,
    String(values.lessonDuration),
  ].filter((v) => v && v.trim()).length;

  return (
    <StudentFormCard
      title={t('fieldsScheduleTitle')}
      populated={populated}
      total={3}
      testId="student-card-schedule"
    >
      <div className={fieldRow3Class}>
        <StudentField label={t('fieldsScheduleDayLabel')}>
          <select
            value={values.lessonDay}
            onChange={(e) => onChange('lessonDay', Number(e.target.value) as LessonDayNumber)}
            className={`${inputClass} first-letter:uppercase`}
          >
            {LESSON_DAY_NUMBERS.map((d) => (
              <option key={d} value={d}>
                {lessonDayName(d, locale).replace(/^./u, (c) => c.toLocaleUpperCase(locale))}
              </option>
            ))}
          </select>
        </StudentField>
        <StudentField label={t('fieldsScheduleTimeLabel')}>
          <input
            type="time"
            lang={locale}
            value={values.lessonTime}
            onChange={(e) => onChange('lessonTime', e.target.value)}
            className={monoInputClass}
          />
        </StudentField>
        <StudentField label={t('fieldsScheduleDurationLabel')} isGroup>
          <StudentSegmented
            columnsClass="grid-cols-3"
            value={values.lessonDuration}
            onChange={(minutes) => onChange('lessonDuration', minutes)}
            options={LESSON_DURATIONS.map((d) => ({
              value: d as number,
              label: t('fieldsScheduleDurationMinSuffix', { minutes: d }),
            }))}
          />
        </StudentField>
      </div>
    </StudentFormCard>
  );
};
