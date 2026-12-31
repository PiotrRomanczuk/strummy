'use client';

import { useLocale, useTranslations } from 'next-intl';

import type { LessonDayNumber } from '@/schemas/StudentIntakeSchema';

import { formatLessonTime, lessonDayName } from './student-fields.helpers';
import { INSTRUMENT_KEYS, LEVEL_KEYS, labelFor } from './student-labels.helpers';

const initialsFor = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '—';
  return parts
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
};

type Props = {
  name: string;
  instrument: string;
  skillLevel: string;
  avatarColor: string;
  lessonDay: LessonDayNumber;
  /** 24 h HH:MM; '' when unset. */
  lessonTime: string;
  lessonDuration: number;
  /** Null leaves the row out: the viewer does not set rates. */
  lessonRate: string | null;
};

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline justify-between gap-3">
    <span className="text-[var(--ink-4)]">{label}</span>
    <span className="text-right font-[family-name:var(--mono)] font-medium">{value}</span>
  </div>
);

/** Live preview of the "Dodaj ucznia" form: avatar, name, instrument · level, slot, rate, account. */
export const CreateStudentFormPreview = ({
  name,
  instrument,
  skillLevel,
  avatarColor,
  lessonDay,
  lessonTime,
  lessonDuration,
  lessonRate,
}: Props) => {
  const t = useTranslations('Users');
  const locale = useLocale();
  const slot = [
    [lessonDayName(lessonDay, locale), lessonTime ? formatLessonTime(lessonTime) : '']
      .filter(Boolean)
      .join(', '),
    t('fieldsScheduleDurationMinSuffix', { minutes: lessonDuration }),
  ].join(' · ');
  const rate = lessonRate?.trim() ? `${lessonRate.trim()} zł` : '—';
  const headline = [
    labelFor(INSTRUMENT_KEYS, instrument, t),
    labelFor(LEVEL_KEYS, skillLevel, t),
  ].join(' · ');

  return (
    <div data-testid="create-student-preview">
      <div className="mb-3.5 text-[11px] font-medium uppercase tracking-[.14em] text-[var(--ink-4)]">
        {t('previewHeading')}
      </div>
      <div className="mb-4 flex items-center gap-3">
        <div
          className="grid size-[52px] shrink-0 place-items-center rounded-full text-lg font-semibold text-white"
          style={{ background: avatarColor || 'var(--gold-dim)' }}
        >
          {initialsFor(name)}
        </div>
        <div className="min-w-0">
          <div className="break-words font-[family-name:var(--serif)] text-[19px] font-medium">
            {name || t('previewNameFallback')}
          </div>
          <div className="text-xs text-[var(--ink-3)]">{headline}</div>
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-[var(--rule)] pt-3.5 text-xs">
        <Row label={t('previewLessonLabel')} value={slot} />
        {lessonRate !== null && <Row label={t('previewRateLabel')} value={rate} />}
        <Row label={t('previewAccountLabel')} value={t('previewAccountValue')} />
      </div>
    </div>
  );
};
