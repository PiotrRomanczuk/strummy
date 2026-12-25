'use client';

import { useState, useTransition } from 'react';

import { updateLessonSongStatus } from '@/app/dashboard/lessons/actions';
import { STAGES, type StageKey } from '@/components/songs/SongPrimitives';

/**
 * The stage as the five steps show it. `slow_tempo` exists only on a lesson song;
 * it counts as "started", as in the repertoire.
 */
export const toStage = (value: string | null): StageKey | null =>
  value === 'slow_tempo' ? 'started' : (STAGES.find((stage) => stage.key === value)?.key ?? null);

/** The action throws on failure; tolerate one that returns `{ error }` too. */
const isFailure = (result: unknown): boolean =>
  typeof result === 'object' && result !== null && 'error' in result;

/**
 * Stage of one lesson song: changes optimistically, rolls back to the previous
 * stage when the save fails and exposes `hasError` so the UI can say so.
 */
export const useSongStage = (lessonId: string, songId: string, initialStatus: string | null) => {
  const [status, setStatus] = useState<StageKey | null>(toStage(initialStatus));
  const [hasError, setHasError] = useState(false);
  // The stage can change elsewhere: the phone and the desktop layout are both on the
  // page, and an approved lesson draft writes stages. Take it when the page brings it.
  const [pageStatus, setPageStatus] = useState(initialStatus);
  if (initialStatus !== pageStatus) {
    setPageStatus(initialStatus);
    setStatus(toStage(initialStatus));
    setHasError(false);
  }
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
