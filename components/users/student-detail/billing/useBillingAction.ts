'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';

import { useIsHydrated } from '@/hooks/useIsHydrated';

/** Run one billing action, refresh the page when it worked, say so when it did not. */
export function useBillingAction() {
  const router = useRouter();
  const [hasFailed, setHasFailed] = useState(false);
  const [isPending, startTransition] = useTransition();
  // A click before hydration would be lost silently; the buttons wait for React.
  const isHydrated = useIsHydrated();

  const run = (action: () => Promise<object>, onDone?: () => void) => {
    setHasFailed(false);
    startTransition(async () => {
      const result = await action();
      if ('error' in result) {
        setHasFailed(true);
        return;
      }
      onDone?.();
      router.refresh();
    });
  };

  return { run, hasFailed, isBusy: isPending || !isHydrated };
}
