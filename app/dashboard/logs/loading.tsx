import { useTranslations } from 'next-intl';

import { Skeleton } from '@/components/ui/skeleton';

export default function LogsLoading() {
  const t = useTranslations('Loading');
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="space-y-3 px-4 py-6 md:px-8">
      <span className="sr-only">{t('label')}</span>
      <Skeleton className="h-8 w-2/5 bg-[var(--rule-2)]" />
      <Skeleton className="h-3 w-1/4 bg-[var(--rule-2)]" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-[38px] w-full bg-[var(--rule-2)]" />
      ))}
    </div>
  );
}
