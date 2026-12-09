'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import type { SongOption } from '@/lib/services/lesson-form-data';
import { cn } from '@/lib/utils';

import { LessonAddSong } from './LessonDetail.AddSong';

const barButtonClass =
  'ui-tap flex-1 cursor-pointer rounded-lg border px-4 text-sm font-medium disabled:cursor-wait disabled:opacity-60';

/** A lesson that has not happened yet can be closed from the phone. */
const isOpenLesson = (status: string): boolean =>
  ['scheduled', 'in_progress'].includes(status.toLowerCase());

/**
 * Sticky bar above the bottom navigation (staff): "+ Song" and "Finish lesson".
 * Finishing is the existing `PUT /api/lessons/[id]` with `status: COMPLETED`.
 */
export const MobileActions = ({
  lessonId,
  status,
  currentSongIds,
  library,
}: {
  lessonId: string;
  status: string;
  currentSongIds: string[];
  library: SongOption[];
}) => {
  const t = useTranslations('Lessons');
  const router = useRouter();
  const [isBusy, setIsBusy] = useState(false);
  const [hasError, setHasError] = useState(false);
  const canFinish = isOpenLesson(status);

  const finish = async () => {
    setIsBusy(true);
    setHasError(false);
    try {
      const res = await fetch(`/api/lessons/${lessonId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'COMPLETED' }),
      });
      if (!res.ok) throw new Error('finish failed');
      router.refresh();
    } catch {
      setHasError(true);
    } finally {
      setIsBusy(false);
    }
  };

  if (library.length === 0 && !canFinish) return null;

  return (
    <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 -mx-4 border-t border-[var(--rule)] bg-[var(--ivory)] px-4 py-2.5">
      {hasError && (
        <p role="alert" className="mt-0 mb-2 text-xs text-[var(--danger)]">
          {t('mobileFinishFailed')}
        </p>
      )}
      <div className="flex gap-2">
        {library.length > 0 && (
          <LessonAddSong
            lessonId={lessonId}
            currentIds={currentSongIds}
            library={library}
            className={cn(
              barButtonClass,
              'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-2)]'
            )}
          />
        )}
        {canFinish && (
          <button
            type="button"
            onClick={finish}
            disabled={isBusy}
            className={cn(
              barButtonClass,
              'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
            )}
          >
            {t('mobileFinishLesson')}
          </button>
        )}
      </div>
    </div>
  );
};
