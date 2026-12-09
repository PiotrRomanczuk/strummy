import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

/** 404 inside Lab: no data hub on this machine, or an address that does not exist. */
export default async function LabNotFound() {
  const t = await getTranslations('Lab.notFound');
  return (
    <div className="container mx-auto px-4 py-16">
      <EmptyState
        variant="card"
        title={t('title')}
        description={t('body')}
        action={{ label: t('cta'), href: '/dashboard' }}
      />
    </div>
  );
}
