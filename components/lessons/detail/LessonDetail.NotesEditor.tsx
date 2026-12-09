'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { Card, CardHeader } from './LessonDetailPrimitives';
import { lessonMono, lessonTextareaClass } from './lesson-detail.styles';

type SaveState =
  { kind: 'idle' } | { kind: 'saving' } | { kind: 'error' } | { kind: 'saved'; at: string };

/** Lesson-notes card: textarea that saves on blur through the lessons API and shows the result. */
export const LessonNotesEditor = ({ lessonId, initial }: { lessonId: string; initial: string }) => {
  const t = useTranslations('Lessons');
  const locale = useLocale();
  const [value, setValue] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [state, setState] = useState<SaveState>({ kind: 'idle' });

  const save = async () => {
    if (value === saved) return;
    setState({ kind: 'saving' });
    try {
      const res = await fetch(`/api/lessons/${lessonId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes: value }),
      });
      if (!res.ok) return setState({ kind: 'error' });
    } catch {
      return setState({ kind: 'error' });
    }
    setSaved(value);
    const at = new Date().toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    setState({ kind: 'saved', at });
  };

  return (
    <Card>
      <CardHeader
        eyebrow={t('planEyebrow')}
        title={t('lessonNotesTitle')}
        action={
          <span
            role="status"
            className={cn(
              'text-xs',
              state.kind === 'error' ? 'text-[var(--danger)]' : 'text-[var(--success)]'
            )}
          >
            {state.kind === 'saving' && (
              <span className="text-[var(--ink-4)]">{t('notesSaving')}</span>
            )}
            {state.kind === 'saved' && (
              <span className={lessonMono}>{t('notesSavedAt', { time: state.at })}</span>
            )}
            {state.kind === 'error' && t('notesSaveFailed')}
          </span>
        }
      />
      <div className="px-6 pb-[22px]">
        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={save}
          aria-label={t('lessonNotesTitle')}
          placeholder={t('lessonNotesPlaceholder')}
          className={cn(
            lessonTextareaClass,
            'min-h-24 px-3.5 py-3',
            state.kind === 'saving' && 'opacity-60'
          )}
        />
        <p className="mt-1 text-xs text-[var(--ink-4)]">{t('notesAutosaveHint')}</p>
      </div>
    </Card>
  );
};
