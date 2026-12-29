'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

import { updateLessonSongNotes } from '@/app/dashboard/lessons/actions';
import { stageLabelKey } from '@/components/songs/SongPrimitives';
import { useSavedText } from '@/hooks/useSavedText';
import type { SongHistoryEntry } from '@/lib/services/lesson-detail-queries';
import { cn } from '@/lib/utils';
import { lessonMono, lessonMonoLabelClass, lessonTextareaClass } from './lesson-detail.styles';
import { toStage } from './useSongStage';

const isFailure = (result: unknown): boolean =>
  typeof result === 'object' && result !== null && 'error' in result;

/** The keys of the toggle: "note" alone, or "notes & history" when earlier lessons are listed. */
const toggleKey = (isOpen: boolean, hasNote: boolean, hasHistory: boolean): string => {
  if (isOpen) return hasHistory ? 'songNotesHide' : 'songNoteHide';
  if (hasHistory) return 'songNotesShow';
  return hasNote ? 'songNoteShow' : 'songNotesAdd';
};

/** "› Note": this lesson's note on the song, plus earlier lessons' takes when given. */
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
  const {
    text: note,
    setText: setNote,
    state,
    commit,
  } = useSavedText(initialNote ?? '', async (value) => {
    const result: unknown = await updateLessonSongNotes(lessonId, songId, value);
    if (isFailure(result)) throw new Error('save failed');
  });
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  const toggleLabel = t(toggleKey(isOpen, Boolean(note), history.length > 0));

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
      {state.kind === 'error' && (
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
              onBlur={canEdit ? commit : undefined}
              readOnly={!canEdit}
              aria-label={t('songNotesPlaceholder')}
              placeholder={t('songNotesPlaceholder')}
              className={cn(
                lessonTextareaClass,
                'min-h-[72px] px-3 py-2.5',
                state.kind === 'saving' && 'opacity-60'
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
