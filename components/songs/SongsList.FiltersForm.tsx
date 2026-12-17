'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { MAIN_TECHNIQUES, isMainTechnique } from '@/lib/music-theory/song-techniques';
import { DIFFICULTY_FILTERS, isDifficultyFilter } from '@/lib/music-theory/song-difficulty';
import type { SongsListFilters, SongsListSort } from '@/lib/services/songs-list-queries';

import { filterControl, filterFieldLabel } from './songs-filter.styles';
import { ALL_SORTS, ALL_SORT_LABEL_KEYS, KEYS, buildHref } from './songs-list.helpers';

type Props = {
  filters: SongsListFilters;
};

const Field = ({
  label,
  className = '',
  children,
}: {
  label: string;
  className?: string;
  children: React.ReactNode;
}) => (
  <label className={`flex flex-col gap-1 md:w-auto ${className}`}>
    <span className={filterFieldLabel}>{label}</span>
    {children}
  </label>
);

/**
 * The four selects of the toolbar: key, technique, difficulty measured from the
 * recording, and one sort select with all ten orderings. Each one applies the
 * moment it changes (a push, so Back undoes it); there is no Apply button.
 * The selects are controlled, so clearing the filters or going Back resets them.
 * Title search and the author field live in their own components.
 */
export const SongsListFiltersForm = ({ filters }: Props) => {
  const t = useTranslations('Songs');
  const router = useRouter();

  const apply = (next: Partial<SongsListFilters>) =>
    router.push(buildHref(next, filters), { scroll: false });

  return (
    <>
      <Field label={t('filterKeyLabel')} className="md:w-[130px]">
        <select
          name="key"
          aria-label={t('filterByKeyAria')}
          value={filters.key ?? ''}
          onChange={(e) => apply({ key: e.target.value || undefined })}
          className={filterControl}
        >
          <option value="">{t('filterAnyOption')}</option>
          {KEYS.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('filterTechniqueLabel')} className="md:w-[170px]">
        <select
          name="technique"
          aria-label={t('filterByTechniqueAria')}
          value={filters.technique ?? ''}
          onChange={(e) =>
            apply({ technique: isMainTechnique(e.target.value) ? e.target.value : undefined })
          }
          className={filterControl}
        >
          <option value="">{t('filterAnyTechniqueOption')}</option>
          {MAIN_TECHNIQUES.map((key) => (
            <option key={key} value={key}>
              {t(`techniqueName.${key}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('filterDifficultyLabel')} className="md:w-[170px]">
        <select
          name="difficulty"
          aria-label={t('filterByDifficultyAria')}
          value={filters.difficulty ?? ''}
          onChange={(e) =>
            apply({ difficulty: isDifficultyFilter(e.target.value) ? e.target.value : undefined })
          }
          className={filterControl}
        >
          <option value="">{t('filterAnyDifficultyOption')}</option>
          {DIFFICULTY_FILTERS.map((key) => (
            <option key={key} value={key}>
              {t(`difficultyFilter.${key}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('listV2.sortAria')} className="md:w-[180px]">
        <select
          name="sort"
          aria-label={t('listV2.sortAria')}
          value={filters.sort}
          onChange={(e) => apply({ sort: e.target.value as SongsListSort })}
          className={filterControl}
        >
          {ALL_SORTS.map((sort) => (
            <option key={sort} value={sort}>
              {t(`listV2.${ALL_SORT_LABEL_KEYS[sort]}`)}
            </option>
          ))}
        </select>
      </Field>
    </>
  );
};
