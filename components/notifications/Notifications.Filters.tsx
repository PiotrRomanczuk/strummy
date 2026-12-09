import { useTranslations } from 'next-intl';

import type { NotificationCategory } from './Notifications.KindIcon';

export type NotificationFilter = 'all' | NotificationCategory;

const FILTERS: { id: NotificationFilter; label: string }[] = [
  { id: 'all', label: 'filterAll' },
  { id: 'lessons', label: 'filterLessons' },
  { id: 'practice', label: 'filterPractice' },
  { id: 'system', label: 'filterSystem' },
];

type Props = { value: NotificationFilter; onChange: (filter: NotificationFilter) => void };

/** Category chips; the row scrolls sideways on a phone instead of wrapping. */
export const NotificationsFilters = ({ value, onChange }: Props) => {
  const t = useTranslations('Notifications');
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
      {FILTERS.map(({ id, label }) => {
        const isActive = value === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={isActive}
            onClick={() => onChange(id)}
            className={`ui-tap shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--gold)] ${
              isActive
                ? 'border-[var(--ink)] bg-[var(--ink)] font-medium text-[var(--paper)]'
                : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:bg-[var(--paper)]'
            }`}
          >
            {t(label)}
          </button>
        );
      })}
    </div>
  );
};
