import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

/**
 * Design v2 1f. The page calls `notFound()` both for a lesson that does not
 * exist and for one the viewer may not read, so the text covers both without
 * telling them apart.
 */
export default async function LessonNotFound() {
  const t = await getTranslations('Lessons');
  return (
    <div className="mx-auto max-w-xl py-8">
      <EmptyState
        variant="card"
        title={t('notFoundTitle')}
        description={t('notFoundBody')}
        action={{ label: t('notFoundBack'), href: '/dashboard/lessons' }}
      />
    </div>
  );
}
