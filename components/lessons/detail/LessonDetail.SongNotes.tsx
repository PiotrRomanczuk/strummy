'use client';

import { useState, useTransition } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { updateLessonSongNotes } from '@/app/dashboard/lessons/actions';
import { stageLabelKey } from '@/components/songs/SongPrimitives';
import type { SongHistoryEntry } from '@/lib/services/lesson-detail-queries';
import { cn } from '@/lib/utils';
import { lessonMono, lessonMonoLabelClass, lessonTextareaClass } from './lesson-detail.styles';
import { toStage } from './useSongStage';

const isFailure = (result: unknown): boolean =>
  typeof result === 'object' && result !== null && 'error' in result;

/** "› Notes & history": this lesson's note on the song, plus earlier lessons' takes. */
export const LessonSongNotes = ({
  lessonId,
  songId,
  initialNote,
  history,
  canEdit,
}: {
  lessonId: string;
  songId: string;
  initialNote: string | null;
  history: SongHistoryEntry[];
  canEdit: boolean;
}) => {
  const t = useTranslations('Lessons');
  const tSongs = useTranslations('Songs');
  const locale = useLocale();
  const [isOpen, setIsOpen] = useState(false);
  const [note, setNote] = useState(initialNote ?? '');
  const [savedNote, setSavedNote] = useState(initialNote ?? '');
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  const toggleLabel = isOpen
    ? t('songNotesHide')
    : note || history.length
      ? t('songNotesShow')
      : t('songNotesAdd');

  const save = (value: string) => {
    if (!canEdit || value === savedNote) return;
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

  const stageName = (status: string | null) => {
    if (!status) return '—';
    const stage = toStage(status);
    return stage ? tSongs(stageLabelKey(stage)) : status;
  };

  // A reader with nothing to read gets no control: "Add note" opened an empty field they cannot fill.
  if (!canEdit && !note && history.length === 0) return null;

  return (
    <div className="w-full">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-expanded={isOpen}
        className={cn(
          lessonMonoLabelClass,
          'mt-2.5 inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0'
        )}
      >
        <Chevron size={10} aria-hidden="true" />
        {toggleLabel}
      </button>
      {hasError && (
        <p role="alert" className="mt-1.5 text-xs text-[var(--danger)]">
          {t('notesSaveFailed')}
        </p>
      )}
      {isOpen && (
        <div className="mt-3 flex flex-col gap-3">
          {(canEdit || note) && (
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              onBlur={(e) => save(e.target.value)}
              readOnly={!canEdit}
              aria-label={t('songNotesPlaceholder')}
              placeholder={t('songNotesPlaceholder')}
              className={cn(
                lessonTextareaClass,
                'min-h-[72px] px-3 py-2.5',
                isPending && 'opacity-60'
              )}
            />
          )}
          {history.length > 0 && (
            <div>
              <div className={cn(lessonMonoLabelClass, 'mb-1.5')}>{t('songHistoryLabel')}</div>
              {history.map((h) => (
                <div
                  key={`${h.date}-${h.status ?? ''}`}
                  className="grid grid-cols-[56px_1fr] gap-2.5 border-b border-[var(--rule-2)] py-1.5 text-xs text-[var(--ink-3)]"
                >
                  <div className={cn(lessonMono, 'text-[11px] text-[var(--ink-4)]')}>
                    {new Date(h.date).toLocaleDateString(locale, {
                      day: 'numeric',
                      month: 'short',
                    })}
                  </div>
                  <div>
                    {stageName(h.status)}
                    {h.notes ? ` · ${h.notes}` : ''}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
