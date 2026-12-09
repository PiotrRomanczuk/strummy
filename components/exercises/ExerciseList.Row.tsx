import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { exerciseLink } from '@/components/songs/song-card/song-card-link.helpers';
import { eyebrow } from '@/components/songs/song-card/song-card.styles';
import { Button } from '@/components/ui/button';
import type { SongExercise } from '@/schemas/SongExerciseSchema';

import { ExerciseDeleteButton } from './ExerciseList.DeleteButton';

/**
 * One saved exercise, design v2 1a/1b: kind as the eyebrow, the name, "song · author", a mono line with part, tempo
 * and source, the note in italics, and the way into the card. A row on the desktop, a card on the phone.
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
    <li className="flex flex-col gap-3 rounded-[14px] border border-[var(--rule)] bg-[var(--card)] p-4 sm:flex-row sm:items-center sm:gap-4 sm:rounded-none sm:border-0 sm:border-b sm:bg-transparent sm:py-3.5 sm:last:border-b-0">
      <div className="min-w-0 flex-1">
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
      <div className="flex flex-wrap items-center gap-2 max-sm:[&>a]:flex-1">
        <Button asChild variant="secondary" size="sm">
          <Link href={href}>{t('open')}</Link>
        </Button>
        <ExerciseDeleteButton exerciseId={exercise.id} name={exercise.name} onDeleted={onDeleted} />
      </div>
    </li>
  );
};
