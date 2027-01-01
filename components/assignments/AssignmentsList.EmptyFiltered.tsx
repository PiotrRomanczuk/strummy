'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';

/** "No assignments match" with a "Clear filters" button back to the bare tab. */
export const AssignmentsEmptyFiltered = ({ clearHref }: { clearHref: string }) => {
  const t = useTranslations('Assignments');
  const router = useRouter();
  return (
    <EmptyState
      variant="filtered"
      title={t('listEmptyFiltered')}
      onClearFilters={() => router.push(clearHref)}
    />
  );
};
