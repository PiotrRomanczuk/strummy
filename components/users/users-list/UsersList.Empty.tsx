'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';

/**
 * Design v2 1c: no people at all -> invite to add the first student; a filter
 * that matches nobody -> "Nikogo nie znaleziono" with "Wyczyść filtry".
 */
export const UsersListEmpty = ({ hasFilters }: { hasFilters: boolean }) => {
  const t = useTranslations('Users');
  const router = useRouter();

  if (hasFilters) {
    return (
      <EmptyState
        variant="filtered"
        title={t('emptyFilteredTitle')}
        description={t('emptyFilteredBody')}
        onClearFilters={() => router.push('/dashboard/users')}
      />
    );
  }
  return (
    <EmptyState
      title={t('emptyFirstTitle')}
      description={t('emptyFirstBody')}
      action={{ label: t('listNewStudentButton'), href: '/dashboard/users/new' }}
    />
  );
};
