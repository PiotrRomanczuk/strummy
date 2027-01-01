import { useTranslations } from 'next-intl';

import { FilterChipRow } from '@/components/shared/ListFilters';
import type { NotificationCategory } from '../Notifications.KindIcon';

export type NotificationFilter = 'all' | NotificationCategory;

const FILTERS: { id: NotificationFilter; label: string }[] = [
  { id: 'all', label: 'filterAll' },
  { id: 'lessons', label: 'filterLessons' },
  { id: 'practice', label: 'filterPractice' },
  { id: 'system', label: 'filterSystem' },
];

/** `?filter=` value → a known filter; anything else shows everything. */
export const toNotificationFilter = (value: string | null): NotificationFilter =>
  FILTERS.find((f) => f.id === value)?.id ?? 'all';

type Props = { value: NotificationFilter; hrefFor: (filter: NotificationFilter) => string };

/** Category chips (the list pattern's FilterChipRow); the choice lives in `?filter=`. */
export const NotificationsFilters = ({ value, hrefFor }: Props) => {
  const t = useTranslations('Notifications');
  return (
    <FilterChipRow
      chips={FILTERS.map(({ id, label }) => ({
        key: id,
        label: t(label),
        href: hrefFor(id),
        isActive: value === id,
      }))}
    />
  );
};
