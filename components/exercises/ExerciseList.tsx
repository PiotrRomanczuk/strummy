import Link from 'next/link';
import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { eyebrow, hint } from '@/components/songs/song-card/song-card.styles';
import { Button } from '@/components/ui/button';
import type { ExerciseSongOption } from '@/lib/services/song-exercises';
import type { ExerciseListParams } from '@/schemas/ExerciseListParamsSchema';
import type { SongExercise } from '@/schemas/SongExerciseSchema';

import { ExerciseFilters } from './ExerciseList.Filters';
import { ExercisePager } from './ExerciseList.Pager';
import { ExerciseRows } from './ExerciseList.Rows';

interface Props {
  /** This page's exercises. */
  exercises: SongExercise[];
  /** Exercises matching the filter across every page. */
  total: number;
  params: ExerciseListParams;
  /** Songs that have exercises, for the song filter. */
  songs: ExerciseSongOption[];
}

/** The exercise library: saved parts of songs, newest first, filtered and paged on the server (#1213). */
export const ExerciseList = ({ exercises, total, params, songs }: Props) => {
  const t = useTranslations('Exercises');
  const isFiltered = Boolean(params.kind || params.song || params.q);
  const isLibraryEmpty = total === 0 && !isFiltered;

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-4 px-4 pb-16 pt-6 sm:px-6">
      <header>
        <div className={eyebrow}>{t('libraryEyebrow')}</div>
        <h1 className="mt-1 font-serif text-[40px] font-normal italic tracking-[-0.02em] text-[var(--ink)]">
          {t('title')}
        </h1>
        <p className={`${hint} mt-1.5`}>{t('subtitle', { count: t('count', { count: total }) })}</p>
      </header>
      <>
        {!isLibraryEmpty && <ExerciseFilters params={params} songs={songs} />}
        {exercises.length === 0 ? (
          isLibraryEmpty ? (
            <EmptyState
              variant="card"
              title={t('emptyTitle')}
              description={t('emptyBody')}
              action={{ label: t('emptyAction'), href: '/dashboard/songs' }}
            />
          ) : (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <h2 className="m-0 text-sm font-semibold text-[var(--ink)]">{t('noMatchTitle')}</h2>
              <Button asChild variant="secondary" size="sm">
                <Link href="/dashboard/exercises">{t('clearFilters')}</Link>
              </Button>
            </div>
          )
        ) : (
          <ExerciseRows exercises={exercises} />
        )}
        <ExercisePager params={params} total={total} />
      </>
    </div>
  );
};
