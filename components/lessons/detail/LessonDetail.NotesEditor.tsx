'use client';

import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';

import { useSavedText } from '@/hooks/useSavedText';
import { cn } from '@/lib/utils';
import { Card, CardHeader } from './LessonDetailPrimitives';
import { lessonMono, lessonTextareaClass } from './lesson-detail.styles';

/** Lesson-notes card: textarea that saves on blur through the lessons API and shows the result. */
export const LessonNotesEditor = ({ lessonId, initial }: { lessonId: string; initial: string }) => {
  const t = useTranslations('Lessons');
  const locale = useLocale();
  const router = useRouter();
  const { text, setText, state, commit } = useSavedText(initial, async (notes) => {
    const res = await fetch(`/api/lessons/${lessonId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes }),
    });
    if (!res.ok) throw new Error('save failed');
    // The other layout holds a copy of these notes: it takes the new text from the page.
    router.refresh();
  });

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
              <span className={lessonMono}>
                {t('notesSavedAt', {
                  time: state.at.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
                })}
              </span>
            )}
            {state.kind === 'error' && t('notesSaveFailed')}
          </span>
        }
      />
      <div className="px-6 pb-[22px]">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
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
