'use client';

import { useCallback, useEffect, useState } from 'react';
import { SHOW_AI_FEATURES } from '@/lib/config/features';
import type { AIDebugResponse, HealthResponse } from '@/types/health';

/** The last good result stays in `data` when a later fetch fails. */
export interface DebugSlice<T> {
  data: T | null;
  /** Time of the last successful fetch. */
  checkedAt: Date | null;
  hasError: boolean;
}

const EMPTY: DebugSlice<never> = { data: null, checkedAt: null, hasError: false };

async function loadJson<T>(url: string, isValid: (body: unknown) => boolean): Promise<T> {
  const res = await fetch(url);
  const body: unknown = await res.json();
  if (!isValid(body)) throw new Error(`Unexpected response from ${url}`);
  return body as T;
}

const isHealth = (body: unknown) =>
  typeof body === 'object' && body !== null && 'services' in body && 'crons' in body;
const isAiDebug = (body: unknown) =>
  typeof body === 'object' && body !== null && 'providerFactory' in body && 'queue' in body;

function settle<T>(result: PromiseSettledResult<T>, prev: DebugSlice<T>): DebugSlice<T> {
  if (result.status === 'fulfilled') {
    return { data: result.value, checkedAt: new Date(), hasError: false };
  }
  return { ...prev, hasError: true };
}

export function useDebugData() {
  const [health, setHealth] = useState<DebugSlice<HealthResponse>>(EMPTY);
  const [ai, setAi] = useState<DebugSlice<AIDebugResponse>>(EMPTY);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const [healthRes, aiRes] = await Promise.allSettled([
        loadJson<HealthResponse>('/api/health', isHealth),
        // The endpoint is closed while AI is off: no panel, not an error.
        SHOW_AI_FEATURES ? loadJson<AIDebugResponse>('/api/ai/debug', isAiDebug) : null,
      ]);
      setHealth((prev) => settle(healthRes, prev));
      if (aiRes.status === 'rejected' || aiRes.value) {
        setAi((prev) => settle(aiRes as PromiseSettledResult<AIDebugResponse>, prev));
      }
      setHasLoadedOnce(true);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { health, ai, isLoading, hasLoadedOnce, refresh };
}
