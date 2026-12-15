'use client';

import { useLocale, useTranslations } from 'next-intl';

import { WEEK_OPTIONS } from '@/schemas/RecurringLessonSchema';
import { LessonFormSegmented } from './LessonForm.Segmented';
import { FIELD, INPUT, LABEL } from './lesson-form.styles';
import { formatClock, formatShortDate, seriesDates } from './lesson-form.helpers';

const WEEK_LABEL_KEYS: Record<number, string> = {
  4: 'weeks4',
  6: 'weeks6',
  8: 'weeks8',
  12: 'weeks12',
};

type Props = {
  repeatWeekly: boolean;
  weeks: number;
  scheduledLocal: string;
  disabled: boolean;
  onRepeatWeekly: (v: boolean) => void;
  onWeeks: (v: number) => void;
};

/** "Repeats": one-off or weekly, the week count, and the dates that will be created. */
export const LessonFormRecurring = ({
  repeatWeekly,
  weeks,
  scheduledLocal,
  disabled,
  onRepeatWeekly,
  onWeeks,
}: Props) => {
  const t = useTranslations('Lessons');
  const locale = useLocale();
  const dates = repeatWeekly ? seriesDates(scheduledLocal, weeks) : [];
  const first = dates[0];

  return (
    <div className={FIELD}>
      <span className={LABEL} id="lesson-repeat-label">
        {t('repeatsLabel')}
      </span>
      <LessonFormSegmented
        labelledBy="lesson-repeat-label"
        disabled={disabled}
        value={repeatWeekly ? 'weekly' : 'once'}
        onChange={(v) => onRepeatWeekly(v === 'weekly')}
        options={[
          { value: 'once', label: t('repeatsOnceShort') },
          {
            value: 'weekly',
            label: t('repeatsWeeklyShort'),
            testId: 'lesson-repeat-weekly-checkbox',
          },
        ]}
      />
      {repeatWeekly && (
        <>
          <label className="mt-1 flex items-center gap-2 text-xs text-[var(--ink-3)]">
            {t('repeatsFor')}
            <select
              className={INPUT}
              value={weeks}
              disabled={disabled}
              onChange={(e) => onWeeks(Number(e.target.value))}
              data-testid="lesson-repeat-weeks-select"
            >
              {WEEK_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {t(WEEK_LABEL_KEYS[opt.value])}
                </option>
              ))}
            </select>
          </label>
          <p className="m-0 text-xs text-[var(--ink-3)]" data-testid="lesson-repeat-dates">
            {first ? (
              <>
                {t('repeatDatesLead')}{' '}
                <span className="font-[family-name:var(--mono)] text-[var(--ink)]">
                  {dates.map((d) => formatShortDate(d, locale)).join(' · ')}
                </span>
                {t('repeatDatesTail', {
                  weekday: `d${first.getDay()}`,
                  time: formatClock(first, locale),
                })}
              </>
            ) : (
              t('repeatDatesPending')
            )}
          </p>
        </>
      )}
    </div>
  );
};
