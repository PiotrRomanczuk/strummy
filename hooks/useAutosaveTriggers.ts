'use client';

import { useEffect, useEffectEvent } from 'react';

export const AUTOSAVE_DELAY_MS = 1500;

/**
 * Saves a text field without waiting for it to be left.
 *
 * - `AUTOSAVE_DELAY_MS` after the last change. A text already handed to `commit`
 *   does not start the timer again, so a failed save is not retried in a loop.
 * - When the field is removed from the page, which fires no blur.
 * - Closing or reloading the tab is held back while something is not saved.
 */
export function useAutosaveTriggers(
  text: string,
  sent: string,
  isUnsaved: boolean,
  commit: () => void
) {
  const save = useEffectEvent(commit);

  useEffect(() => {
    if (text === sent) return;
    const timer = setTimeout(() => save(), AUTOSAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [text, sent]);

  useEffect(() => () => save(), []);

  useEffect(() => {
    if (!isUnsaved) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Older browsers show the prompt only when this is set.
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [isUnsaved]);
}
