import { cn } from '@/lib/utils';
import { formatLessonMonthWeekday } from '../lesson-format.helpers';
import { lessonMono, lessonSerif } from './lesson-detail.styles';

/** Claude Design `DateBlock`: month strip, serif day, weekday. */
export const LessonDateBlock = ({
  iso,
  size = 'lg',
  locale = 'en',
}: {
  iso: string;
  size?: 'md' | 'lg';
  locale?: string;
}) => {
  const isMd = size === 'md';
  const { month, weekday } = formatLessonMonthWeekday(iso, locale);
  return (
    <div
      aria-hidden="true"
      className={cn(
        'shrink-0 overflow-hidden rounded-lg border border-[var(--rule)] bg-[var(--card)] text-center',
        isMd ? 'w-14' : 'w-[72px]'
      )}
    >
      <div
        className={`${lessonMono} bg-[var(--rule-2)] py-1 text-[11px] font-medium uppercase tracking-[.14em] text-[var(--gold-2)]`}
      >
        {month}
      </div>
      <div
        className={cn(
          lessonSerif,
          'pb-0.5 pt-1.5 font-medium leading-none',
          isMd ? 'text-[22px]' : 'text-[30px]'
        )}
      >
        {new Date(iso).getDate()}
      </div>
      <div
        className={`${lessonMono} pb-1.5 text-[11px] uppercase tracking-[.12em] text-[var(--ink-4)]`}
      >
        {weekday}
      </div>
    </div>
  );
};
