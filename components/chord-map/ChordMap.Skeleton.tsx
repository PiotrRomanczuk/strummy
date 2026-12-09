import { useTranslations } from 'next-intl';

import { Skeleton } from '@/components/ui/skeleton';

const BONE = 'bg-[var(--rule-2)]';

/** Placeholder shaped like the chord map: heading, summary card, three tiles. */
export function ChordMapSkeleton() {
  const t = useTranslations('Loading');
  return (
    <div
      role="status"
      aria-busy="true"
      aria-live="polite"
      className="mx-auto flex max-w-6xl flex-col gap-4 px-4 pb-16 pt-6 sm:px-8"
    >
      <span className="sr-only">{t('label')}</span>
      <Skeleton className={`h-[26px] w-2/5 ${BONE}`} />
      <Skeleton className={`h-3 w-3/5 ${BONE}`} />
      <Skeleton className={`h-[70px] w-full rounded-xl ${BONE}`} />
      <div className="grid grid-cols-3 gap-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className={`h-14 rounded-[10px] ${BONE}`} />
        ))}
      </div>
    </div>
  );
}
