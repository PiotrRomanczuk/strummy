'use client';

import { useCallback, useEffect, useState } from 'react';

/** Seconds the "resend" button stays locked after a link went out. */
export const RESEND_COOLDOWN_SECONDS = 60;

/** `m:ss` for the countdown label: 42 → "0:42", 60 → "1:00". */
export function formatCooldown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

/**
 * Counts down from `RESEND_COOLDOWN_SECONDS` as soon as it mounts. Browser-only
 * courtesy: the server enforces its own limit. `restart()` begins again after a resend.
 */
export function useResendCooldown(seconds = RESEND_COOLDOWN_SECONDS) {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setTimeout(() => setRemaining((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [remaining]);

  const restart = useCallback(() => setRemaining(seconds), [seconds]);
  return { remaining, isLocked: remaining > 0, restart };
}
