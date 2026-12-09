import { useTranslations } from 'next-intl';

import EmptyState from '@/components/shared/EmptyState';
import { ListPageHeader } from '@/components/shared/ListPageHeader';
import { ListPagination } from '@/components/shared/ListPagination';
import type { ExerciseSongOption } from '@/lib/services/song-exercises';
import {
  EXERCISES_PAGE_SIZE,
  exerciseListHref,
  exercisePageCount,
  type ExerciseListParams,
} from '@/schemas/ExerciseListParamsSchema';
import type { SongExercise } from '@/schemas/SongExerciseSchema';

import { ExerciseFilters } from './ExerciseList.Filters';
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

  const pages = exercisePageCount(total);
  const page = Math.min(params.page, Math.max(pages, 1));
  const from = (page - 1) * EXERCISES_PAGE_SIZE + 1;
  const to = Math.min(page * EXERCISES_PAGE_SIZE, total);

  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-4 px-4 pb-16 pt-6 sm:px-6">
      <ListPageHeader
        eyebrow={t('libraryEyebrow')}
        title={t('title')}
        subtitle={t('subtitle', { count: t('count', { count: total }) })}
      />
      {!isLibraryEmpty && <ExerciseFilters params={params} songs={songs} />}
      {isLibraryEmpty ? (
        <EmptyState
          variant="card"
          title={t('emptyTitle')}
          description={t('emptyBody')}
          action={{ label: t('emptyAction'), href: '/dashboard/songs' }}
        />
      ) : (
        <ExerciseRows
          exercises={exercises}
          empty={
            <EmptyState
              title={t('noMatchTitle')}
              action={{ label: t('clearFilters'), href: '/dashboard/exercises' }}
            />
          }
        />
      )}
      <ListPagination
        page={page}
        totalPages={pages}
        hrefForPage={(n) => exerciseListHref({ ...params, page: n })}
        labels={{ prev: t('previous'), next: t('next'), status: t('range', { from, to, total }) }}
      />
    </div>
  );
};
