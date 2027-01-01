'use client';

import { useRouter } from 'next/navigation';
import { useState, type MouseEvent } from 'react';

/** `round`: answers not sent yet. `result`: a finished round that failed to save. */
export type AtRisk = 'round' | 'result' | null;

/** Asks before an action that would throw away answers nobody has stored. */
export function useLeaveGuard(atRisk: AtRisk) {
  const router = useRouter();
  const [pending, setPending] = useState<(() => void) | null>(null);

  const guard = (leave: () => void) => (atRisk ? setPending(() => leave) : leave());

  /** For a link: it navigates by itself unless something would be lost. */
  const guardLink = (href: string) => (event: MouseEvent) => {
    if (!atRisk) return;
    event.preventDefault();
    setPending(() => () => router.push(href));
  };

  const stay = () => setPending(null);
  const confirm = () => {
    pending?.();
    setPending(null);
  };

  return { isAsking: pending !== null, guard, guardLink, stay, confirm };
}
