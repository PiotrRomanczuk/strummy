'use client';

import { useEffect, useRef, type MouseEvent } from 'react';

/**
 * The remove button unmounts itself. Once the link is gone, move focus to the
 * picker trigger of the same item, or to its text input when there is none.
 */
export const useUnlinkFocus = (songId: string | undefined, unlink: () => void) => {
  /** The editor row to focus in; set only between a click and the unlink. */
  const pendingRow = useRef<Element | null>(null);

  useEffect(() => {
    const row = pendingRow.current;
    if (songId || !row) return;
    pendingRow.current = null;
    const target = row.querySelector<HTMLElement>('[aria-haspopup]') ?? row.querySelector('input');
    target?.focus();
  }, [songId]);

  return (event: MouseEvent<HTMLElement>) => {
    pendingRow.current = event.currentTarget.closest('[data-checklist-item]');
    unlink();
  };
};
