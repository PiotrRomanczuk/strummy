import { useTranslations } from 'next-intl';

type Props = {
  unread: number;
  /** Only known when the whole list is loaded; `null` hides both counters. */
  counts: { today: number; week: number } | null;
};

/** Light summary card: up to three numbers in one frame (design v2 1a). */
export const NotificationsDigest = ({ unread, counts }: Props) => {
  const t = useTranslations('Notifications');
  const stats: [number, string][] = [[unread, t('digestUnread')]];
  if (counts) {
    stats.push([counts.today, t('digestToday')], [counts.week, t('digestWeek')]);
  }

  return (
    <div
      role="group"
      aria-label={t('digestTitle')}
      className={`grid overflow-hidden rounded-xl border border-[var(--rule)] bg-[var(--card)] ${
        counts ? 'grid-cols-3' : 'grid-cols-1'
      }`}
    >
      {stats.map(([value, label]) => (
        <div
          key={label}
          className="border-l border-[var(--rule)] px-3.5 py-3.5 first:border-l-0 md:px-[18px]"
        >
          <b className="block font-[family-name:var(--serif)] text-[26px] font-normal leading-none text-[var(--ink)]">
            {value}
          </b>
          <span className="text-[12.5px] text-[var(--ink-4)]">{label}</span>
        </div>
      ))}
    </div>
  );
};
