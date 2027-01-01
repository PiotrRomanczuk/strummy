import { getTranslations } from 'next-intl/server';

import { cn } from '@/lib/utils';

import { AWAITING_DOT, STATUS_DOT } from './MonthCalendar.EventChip';

/** Status key under the grid. "Awaiting" is a staff-only state, so students do not see it. */
export const MonthCalendarLegend = async ({ showAwaiting }: { showAwaiting: boolean }) => {
  const t = await getTranslations('Calendar');
  const items: [string, string][] = [
    [STATUS_DOT.scheduled, t('legendScheduled')],
    [STATUS_DOT.in_progress, t('legendInProgress')],
    [STATUS_DOT.completed, t('legendCompleted')],
    ...(showAwaiting ? ([[AWAITING_DOT, t('legendAwaiting')]] as [string, string][]) : []),
    [STATUS_DOT.cancelled, t('legendCancelled')],
  ];
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1.5 border-t border-[var(--rule)] px-4 py-3 text-[13px] text-[var(--ink-3)]">
      {items.map(([dot, label]) => (
        <li key={label} className="flex items-center gap-1.5">
          <span aria-hidden="true" className={cn('size-1.5 rounded-full', dot)} />
          {label}
        </li>
      ))}
    </ul>
  );
};
