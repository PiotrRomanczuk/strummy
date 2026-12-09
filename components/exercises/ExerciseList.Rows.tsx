'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import type { SongExercise } from '@/schemas/SongExerciseSchema';

import { ExerciseRow } from './ExerciseList.Row';

/**
 * The page's exercises plus the notice after a delete. The notice lives here and not in the row, because the row
 * is gone as soon as the list refreshes.
 */
export const ExerciseRows = ({ exercises }: { exercises: SongExercise[] }) => {
  const t = useTranslations('Exercises');
  const [deletedName, setDeletedName] = useState<string | null>(null);

  return (
    <>
      {deletedName && (
        <p
          role="status"
          className="rounded-lg border border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)] px-3.5 py-2.5 text-[13px] text-[var(--success)]"
        >
          {t('deleted', { name: deletedName })}
        </p>
      )}
      <ul className="flex flex-col gap-2 sm:gap-0 sm:overflow-hidden sm:rounded-[14px] sm:border sm:border-[var(--rule)] sm:bg-[var(--card)] sm:shadow-[var(--shadow-sm)]">
        {exercises.map((exercise) => (
          <ExerciseRow key={exercise.id} exercise={exercise} onDeleted={setDeletedName} />
        ))}
      </ul>
    </>
  );
};
