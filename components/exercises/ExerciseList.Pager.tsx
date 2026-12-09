import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import {
  EXERCISES_PAGE_SIZE,
  exerciseListHref,
  exercisePageCount,
  type ExerciseListParams,
} from '@/schemas/ExerciseListParamsSchema';

const step = buttonVariants({ variant: 'secondary', size: 'sm' });

/** "← Previous · 26–50 of 61 · Next →", keeping the filter; gone when everything fits on one page. */
export const ExercisePager = ({ params, total }: { params: ExerciseListParams; total: number }) => {
  const t = useTranslations('Exercises');
  const pages = exercisePageCount(total);
  if (pages <= 1) return null;
  const page = Math.min(params.page, pages);
  const from = (page - 1) * EXERCISES_PAGE_SIZE + 1;
  const to = Math.min(page * EXERCISES_PAGE_SIZE, total);

  return (
    <nav aria-label={t('pagesLabel')} className="flex items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={exerciseListHref({ ...params, page: page - 1 })} className={step} rel="prev">
          {t('previous')}
        </Link>
      ) : (
        <span />
      )}
      <span
        className="font-mono text-[11.5px] text-[var(--ink-4)]"
        title={t('pageOf', { page, pages })}
      >
        {t('range', { from, to, total })}
      </span>
      {page < pages ? (
        <Link href={exerciseListHref({ ...params, page: page + 1 })} className={step} rel="next">
          {t('next')}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
};
