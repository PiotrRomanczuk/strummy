'use client';

import { useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';

import { DataList } from '@/components/shared/DataList';
import type { SongExercise } from '@/schemas/SongExerciseSchema';

import { EXERCISE_ROW_TEMPLATE, ExerciseRow } from './ExerciseList.Row';

/**
 * The page's exercises plus the notice after a delete. The notice lives here and not in the row, because the row
 * is gone as soon as the list refreshes.
 */
export const ExerciseRows = ({
  exercises,
  empty,
}: {
  exercises: SongExercise[];
  /** Shown inside the list when the filter matches nothing. */
  empty: ReactNode;
}) => {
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
      <DataList
        template={EXERCISE_ROW_TEMPLATE}
        columns={[{ label: t('columnExercise') }, { label: '' }]}
        empty={empty}
      >
        {exercises.map((exercise) => (
          <ExerciseRow key={exercise.id} exercise={exercise} onDeleted={setDeletedName} />
        ))}
      </DataList>
    </>
  );
};
