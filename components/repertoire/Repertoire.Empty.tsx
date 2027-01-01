import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import EmptyState from '@/components/shared/EmptyState';

const LIBRARY_HREF = '/dashboard/songs';
const REPERTOIRE_HREF = '/dashboard/repertoire';

/** Empty table body: no songs at all, or no match for the active filters. */
export const RepertoireEmpty = async ({ isFiltered }: { isFiltered: boolean }) => {
  const t = await getTranslations('Repertoire');

  if (isFiltered) {
    return (
      <p className="m-0 font-sans text-[13.5px] not-italic text-[var(--ink-3)]">
        {t('emptyFiltered')}{' '}
        <Link href={REPERTOIRE_HREF} className="text-[var(--gold-2)] hover:underline">
          {t('clearFilters')}
        </Link>
      </p>
    );
  }

  return (
    <EmptyState
      title={t('emptyTitle')}
      description={t('emptyBody')}
      action={{ label: t('libraryButton'), href: LIBRARY_HREF }}
    />
  );
};
