'use client';

import { useState, useTransition } from 'react';
import { useTranslations } from 'next-intl';

import { updateLessonSongNotes } from '@/app/dashboard/lessons/actions';
import { cn } from '@/lib/utils';

import { lessonTextareaClass } from './lesson-detail.styles';

const isFailure = (result: unknown): boolean =>
  typeof result === 'object' && result !== null && 'error' in result;

/** Note of one song at this lesson: a textarea saved on blur (staff) or plain text (student). */
export const MobileSongNote = ({
  lessonId,
  songId,
  initialNote,
  canEdit,
}: {
  lessonId: string;
  songId: string;
  initialNote: string | null;
  canEdit: boolean;
}) => {
  const t = useTranslations('Lessons');
  const [note, setNote] = useState(initialNote ?? '');
  const [savedNote, setSavedNote] = useState(initialNote ?? '');
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (!canEdit) {
    return note ? (
      <p className="mt-2.5 mb-0 whitespace-pre-line text-[13px] text-[var(--ink-2)]">{note}</p>
    ) : null;
  }

  const save = (value: string) => {
    if (value === savedNote) return;
    setHasError(false);
    startTransition(async () => {
      try {
        const result: unknown = await updateLessonSongNotes(lessonId, songId, value);
        if (isFailure(result)) throw new Error('save failed');
        setSavedNote(value);
      } catch {
        setHasError(true);
      }
    });
  };

  return (
    <div className="mt-2.5">
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        onBlur={(e) => save(e.target.value)}
        aria-label={t('songNotesPlaceholder')}
        placeholder={t('songNotesPlaceholder')}
        className={cn(lessonTextareaClass, 'min-h-11 px-3 py-2.5', isPending && 'opacity-60')}
      />
      {hasError && (
        <p role="alert" className="mt-1 mb-0 text-xs text-[var(--danger)]">
          {t('notesSaveFailed')}
        </p>
      )}
    </div>
  );
};
