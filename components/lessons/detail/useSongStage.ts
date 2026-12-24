'use client';

import { useState, useTransition } from 'react';

import { updateLessonSongStatus } from '@/app/dashboard/lessons/actions';
import { STAGES, type StageKey } from '@/components/songs/SongPrimitives';

const isStageKey = (value: string | null): value is StageKey =>
  value != null && STAGES.some((stage) => stage.key === value);

/** The action throws on failure; tolerate one that returns `{ error }` too. */
const isFailure = (result: unknown): boolean =>
  typeof result === 'object' && result !== null && 'error' in result;

/**
 * Stage of one lesson song: changes optimistically, rolls back to the previous
 * stage when the save fails and exposes `hasError` so the UI can say so.
 */
export const useSongStage = (lessonId: string, songId: string, initialStatus: string | null) => {
  const [status, setStatus] = useState<StageKey | null>(
    isStageKey(initialStatus) ? initialStatus : null
  );
  const [hasError, setHasError] = useState(false);
  const [isPending, startTransition] = useTransition();

  const commit = (key: StageKey) => {
    if (key === status) return;
    const previous = status;
    setStatus(key);
    setHasError(false);
    startTransition(async () => {
      try {
        const result: unknown = await updateLessonSongStatus(lessonId, songId, key);
        if (isFailure(result)) throw new Error('save failed');
      } catch {
        // After an `await` React no longer counts updates as part of the transition:
        // unwrapped, "try again" showed up while the buttons were still disabled.
        startTransition(() => {
          setStatus(previous);
          setHasError(true);
        });
      }
    });
  };

  return { status, hasError, isPending, commit };
};
