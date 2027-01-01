import { CircleHelp } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

/** Missing profile, or one this viewer may not read: both look the same (design v2 1e). */
export default async function StudentNotFound() {
  const t = await getTranslations('Users');
  return (
    <div className="px-4 py-16 md:px-8">
      <EmptyState
        icon={CircleHelp}
        title={t('detailNotFoundTitle')}
        description={t('detailNotFoundDescription')}
        action={{ label: t('detailNotFoundBack'), href: '/dashboard/users' }}
      />
    </div>
  );
}
