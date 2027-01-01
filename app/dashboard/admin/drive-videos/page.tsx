import { getTranslations } from 'next-intl/server';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';

export async function generateMetadata() {
  const t = await getTranslations('AdminDriveVideos');
  return { title: t('title') };
}

export default function Page() {
  const t = useTranslations('AdminDriveVideos');
  return (
    <div className="mx-auto w-full max-w-md space-y-3 p-4 sm:p-6">
      <h1 className="m-0 font-[family-name:var(--serif)] text-2xl font-normal text-[var(--ink)]">
        {t('title')}
      </h1>
      <div className="rounded-[14px] border border-[var(--rule)] bg-[var(--card)]">
        <EmptyState
          title={t('emptyTitle')}
          description={t('emptyDescription')}
          action={{ label: t('back'), href: '/dashboard/admin/debug' }}
        />
      </div>
    </div>
  );
}
