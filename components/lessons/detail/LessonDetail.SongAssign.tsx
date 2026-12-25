'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { quickAssignSongFromLesson } from '@/app/dashboard/lessons/actions';
import { lessonGhostButtonClass } from './lesson-detail.styles';

/** "+ Zadaj": assign this song to the student as homework in one click. */
export const LessonSongAssign = ({
  lessonId,
  songId,
  songTitle,
  studentId,
}: {
  lessonId: string;
  songId: string;
  songTitle: string;
  studentId: string;
}) => {
  const t = useTranslations('Lessons');
  const [isDone, setIsDone] = useState(false);
  const [isPending, startTransition] = useTransition();
  if (isDone) {
    return <span className="text-xs text-[var(--success)]">✓ {t('assignedAsHomework')}</span>;
  }
  return (
    <button
      type="button"
      title={t('assignAsHomework')}
      aria-label={t('assignAsHomework')}
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const res = await quickAssignSongFromLesson(lessonId, songId, songTitle, studentId).catch(
            () => null
          );
          if (res && !('error' in res)) setIsDone(true);
          else toast.error(t('songAssignFailed', { title: songTitle }));
        })
      }
      className={`ui-tap ${lessonGhostButtonClass} px-2.5 py-1`}
    >
      + {t('assignShort')}
    </button>
  );
};
