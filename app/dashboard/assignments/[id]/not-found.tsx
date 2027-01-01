import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

/** `notFound()` from the detail page: no such assignment (deleted, or a stale link). */
export default async function AssignmentNotFound() {
  const t = await getTranslations('Assignments');

  return (
    <div className="mx-auto max-w-[960px] px-4 py-10 md:px-8">
      <EmptyState
        variant="card"
        title={t('detailNotFoundTitle')}
        description={t('detailNotFoundDescription')}
        action={{ label: t('detailBackLink'), href: '/dashboard/assignments' }}
      />
    </div>
  );
}
