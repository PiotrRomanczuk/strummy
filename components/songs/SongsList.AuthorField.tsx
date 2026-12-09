'use client';

import Link from 'next/link';
import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import type { SongsListFilters } from '@/lib/services/songs-list-queries';

import { filterControl } from './songs-filter.styles';
import { buildHref, clearFiltersHref, hasActiveFilters } from './songs-list.helpers';

/**
 * Author text filter (debounced like the title search) and, when anything
 * narrows the list, the "Clear filters" link that drops every filter at once.
 */
export const SongsListAuthorField = ({ filters }: { filters: SongsListFilters }) => {
  const t = useTranslations('Songs');
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyDebounced = (author: string) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      router.replace(buildHref({ author: author.trim() || undefined }, filters), {
        scroll: false,
      });
    }, 350);
  };

  return (
    <>
      <input
        type="text"
        name="author"
        defaultValue={filters.author ?? ''}
        placeholder={t('authorPlaceholder')}
        aria-label={t('filterByAuthorAria')}
        onChange={(e) => applyDebounced(e.target.value)}
        className={`${filterControl} md:h-[30px] md:w-[160px]`}
      />
      {hasActiveFilters(filters) && (
        <Link
          href={clearFiltersHref(filters)}
          className="text-[12.5px] text-[var(--gold-2)] underline-offset-2 hover:underline"
        >
          {t('clearFilters')}
        </Link>
      )}
    </>
  );
};
