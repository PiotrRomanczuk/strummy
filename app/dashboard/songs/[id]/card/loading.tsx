import { getTranslations } from 'next-intl/server';

import { Skeleton } from '@/components/ui/skeleton';

/** The card while it loads (design v2 2b): the title block, the transport bar, the two blocks under it. */
export default async function Loading() {
  const t = await getTranslations('SongCard');
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={t('loadingCard')}
      className="mx-auto flex max-w-[1180px] flex-col gap-5 px-4 pb-16 pt-6 sm:px-6"
    >
      <div className="flex flex-col gap-3">
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-12 w-2/3 max-w-md" />
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="h-16 w-full rounded-[14px]" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,1fr)]">
        <Skeleton className="aspect-video w-full rounded-[14px]" />
        <Skeleton className="h-64 w-full rounded-[14px]" />
      </div>
      <Skeleton className="h-40 w-full rounded-[14px]" />
    </div>
  );
}
