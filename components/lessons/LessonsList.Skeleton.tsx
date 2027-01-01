import { useTranslations } from 'next-intl';

import { Skeleton } from '@/components/ui/skeleton';

const Bone = ({ className }: { className: string }) => (
  <Skeleton className={`bg-[var(--rule-2)] ${className}`} />
);

/** Loading state in the shape of the lessons table (design v2, 1c). */
export function LessonsListSkeleton({ rows = 6 }: { rows?: number }) {
  const t = useTranslations('Loading');
  return (
    <div role="status" aria-busy="true" aria-live="polite" className="space-y-4 px-4 py-6 sm:px-8">
      <span className="sr-only">{t('label')}</span>
      <div className="space-y-2">
        <Bone className="h-3 w-24" />
        <Bone className="h-8 w-40" />
      </div>
      <div className="flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <Bone key={i} className="h-8 w-28 rounded-full" />
        ))}
      </div>
      <div className="overflow-hidden rounded-[10px] border border-[var(--rule)] bg-[var(--card)]">
        <Bone className="h-10 w-full rounded-none" />
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="grid grid-cols-[72px_1fr_120px] items-center gap-4 border-t border-[var(--rule-2)] px-5 py-4 md:grid-cols-[92px_2.4fr_1.3fr_80px_130px_1.4fr]"
          >
            <Bone className="h-4 w-14" />
            <Bone className="h-4 w-3/4" />
            <Bone className="h-4 w-20" />
            <Bone className="hidden h-4 w-10 md:block" />
            <Bone className="hidden h-4 w-20 md:block" />
            <Bone className="hidden h-5 w-24 rounded-full md:block" />
          </div>
        ))}
      </div>
    </div>
  );
}
