import { getTranslations } from 'next-intl/server';
import { Skeleton } from '@/components/ui/skeleton';

export default async function LessonLoading() {
  const t = await getTranslations('Theory');
  return (
    <div
      role="status"
      aria-busy="true"
      className="mx-auto max-w-3xl space-y-3 px-4 py-6 md:px-8 md:py-8"
    >
      <span className="sr-only">{t('chapterLoading')}</span>
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-3 w-48" />
      <Skeleton className="mt-4 h-9 w-3/4" />
      <Skeleton className="mt-6 h-4 w-[70%]" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-[85%]" />
    </div>
  );
}
