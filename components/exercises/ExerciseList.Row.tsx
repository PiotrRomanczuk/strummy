import { useTranslations } from 'next-intl';

import { DataListActionCell, DataListRow } from '@/components/shared/DataList';
import { exerciseLink } from '@/components/songs/song-card/song-card-link.helpers';
import { eyebrow } from '@/components/songs/song-card/song-card.styles';
import type { SongExercise } from '@/schemas/SongExerciseSchema';

import { ExerciseDeleteButton } from './ExerciseList.DeleteButton';

/** The exercise's text, then its delete action. */
export const EXERCISE_ROW_TEMPLATE = 'minmax(0, 1fr) auto';

/**
 * One saved exercise, design v2 1a/1b: kind as the eyebrow, the name, "song · author", a mono line with part, tempo
 * and source, the note in italics, and the whole row as the way into the card on that part; Delete sits above the row link.
 */
export const ExerciseRow = ({
  exercise,
  onDeleted,
}: {
  exercise: SongExercise;
  onDeleted: (name: string) => void;
}) => {
  const t = useTranslations('Exercises');
  const href = exerciseLink(`/dashboard/songs/${exercise.songId}/card`, exercise);
  const song = [exercise.songTitle || t('untitledSong'), exercise.songAuthor]
    .filter(Boolean)
    .join(' · ');

  return (
    <DataListRow
      template={EXERCISE_ROW_TEMPLATE}
      href={href}
      label={t('openNamed', { name: exercise.name })}
      mobileSplit
    >
      <div className="min-w-0">
        <div className={eyebrow}>{t(`kinds.${exercise.kind}`)}</div>
        <div className="text-[15px] font-medium text-[var(--ink)]">{exercise.name}</div>
        <div className="truncate text-[13px] text-[var(--ink-3)]">{song}</div>
        <div className="font-mono text-[11.5px] text-[var(--ink-4)]">
          {t('details', {
            part: exercise.partN,
            tempo: exercise.tempoPercent,
            source: t(`sources.${exercise.source}`),
          })}
        </div>
        {exercise.note && (
          <p className="mt-1 text-[13px] italic leading-snug text-[var(--ink-2)]">
            {exercise.note}
          </p>
        )}
      </div>
      <DataListActionCell>
        <ExerciseDeleteButton exerciseId={exercise.id} name={exercise.name} onDeleted={onDeleted} />
      </DataListActionCell>
    </DataListRow>
  );
};
