import { useTranslations } from 'next-intl';

import { Skeleton } from '@/components/ui/skeleton';

/** Shown while the path is read: the title, the card with the next step, two stages. */
export default function RecordingPathLoading() {
  const t = useTranslations('Loading');
  return (
    <div className="space-y-6 px-4 py-6 md:px-8 md:py-7" role="status" aria-busy="true">
      <span className="sr-only">{t('label')}</span>
      <div className="space-y-2">
        <Skeleton className="h-9 w-3/5 max-w-sm" />
        <Skeleton className="h-4 w-4/5 max-w-md" />
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
      <Skeleton className="h-36 w-full rounded-xl" />
      <Skeleton className="h-36 w-full rounded-xl" />
    </div>
  );
}
