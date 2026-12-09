'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Input } from '@/components/ui/input';
import type { ExerciseSongOption } from '@/lib/services/song-exercises';
import { exerciseListHref, type ExerciseListParams } from '@/schemas/ExerciseListParamsSchema';
import { EXERCISE_KINDS, EXERCISE_NAME_MAX } from '@/schemas/SongExerciseSchema';

const SEARCH_DELAY_MS = 300;
const field = 'flex min-w-0 flex-col gap-1 text-[12px] text-[var(--ink-3)]';
const select =
  'h-9 w-full min-w-0 rounded-md border border-[var(--rule)] bg-[var(--card)] px-2 text-[13px] text-[var(--ink)] max-md:min-h-11';

/**
 * Narrows the library by name, kind and song. There is no submit button: a change of kind or song applies at once,
 * typing in the search applies after a short pause. The filter lives in the address (`q`, `kind`, `song`), so a
 * filtered view can be bookmarked and the server pages in the query. A filter always goes back to the first page.
 */
export const ExerciseFilters = ({
  params,
  songs,
}: {
  params: ExerciseListParams;
  songs: ExerciseSongOption[];
}) => {
  const t = useTranslations('Exercises');
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [query, setQuery] = useState(params.q ?? '');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isFiltered = Boolean(params.kind || params.song || params.q);

  useEffect(() => () => clearTimeout(timer.current), []);

  const apply = (change: Partial<ExerciseListParams>) =>
    startTransition(() =>
      router.replace(exerciseListHref({ ...params, ...change, page: 1 }), { scroll: false })
    );

  const onSearch = (value: string) => {
    setQuery(value);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply({ q: value.trim() || undefined }), SEARCH_DELAY_MS);
  };

  return (
    <form
      method="get"
      action="/dashboard/exercises"
      role="search"
      aria-label={t('filtersLabel')}
      onSubmit={(event) => {
        event.preventDefault();
        clearTimeout(timer.current);
        apply({ q: query.trim() || undefined });
      }}
      className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_180px_220px] sm:items-end sm:gap-3"
    >
      <div className={`${field} col-span-2 sm:col-span-1`}>
        <label htmlFor="exercise-filter-q">{t('searchLabel')}</label>
        <Input
          id="exercise-filter-q"
          type="search"
          name="q"
          value={query}
          onChange={(event) => onSearch(event.target.value)}
          maxLength={EXERCISE_NAME_MAX}
          placeholder={t('searchPlaceholder')}
          className="bg-[var(--card)] text-[13px]"
        />
      </div>
      <div className={field}>
        <label htmlFor="exercise-filter-kind">{t('kindLabel')}</label>
        <select
          name="kind"
          id="exercise-filter-kind"
          value={params.kind ?? ''}
          onChange={(event) =>
            apply({ kind: (event.target.value || undefined) as ExerciseListParams['kind'] })
          }
          className={select}
        >
          <option value="">{t('allKinds')}</option>
          {EXERCISE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`kinds.${kind}`)}
            </option>
          ))}
        </select>
      </div>
      <div className={field}>
        <label htmlFor="exercise-filter-song">{t('songLabel')}</label>
        <select
          name="song"
          id="exercise-filter-song"
          value={params.song ?? ''}
          onChange={(event) => apply({ song: event.target.value || undefined })}
          className={select}
        >
          <option value="">{t('allSongs')}</option>
          {songs.map((song) => (
            <option key={song.id} value={song.id}>
              {song.title || t('untitledSong')}
            </option>
          ))}
        </select>
      </div>
      {isFiltered && (
        <Link
          href="/dashboard/exercises"
          className="col-span-2 text-[12.5px] text-[var(--ink-3)] underline underline-offset-2 sm:col-span-3"
        >
          {t('clearFilters')}
        </Link>
      )}
    </form>
  );
};
