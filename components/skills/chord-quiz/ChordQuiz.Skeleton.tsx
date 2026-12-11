import { useTranslations } from 'next-intl';

import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ROUND_CARD } from './chord-quiz.styles';

/** Placeholder for the first question (the session is drawn after mount). */
export function ChordQuizSkeleton() {
  const t = useTranslations('Loading');
  return (
    <div
      role="status"
      aria-busy="true"
      className="grid gap-5 md:grid-cols-2 md:items-center md:gap-16"
    >
      <span className="sr-only">{t('label')}</span>
      <div className="flex flex-col gap-6">
        <div className="space-y-2">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="h-8 w-56 md:h-10" />
        </div>
        <div className={cn(ROUND_CARD, 'grid h-64 place-items-center p-7 md:h-80')}>
          <Skeleton className="h-40 w-32 md:h-56 md:w-44" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-1">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="aspect-[1.6] rounded-xl md:aspect-auto md:h-16" />
        ))}
      </div>
    </div>
  );
}
