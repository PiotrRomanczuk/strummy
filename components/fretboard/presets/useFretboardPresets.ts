'use client';

import { useCallback, useEffect, useState } from 'react';

import {
  deleteFretboardPreset,
  listFretboardPresets,
  saveFretboardPreset,
  type FretboardPreset,
} from '@/app/actions/fretboard-presets';

export type PresetsFailure = 'list' | 'save' | 'remove' | null;
type Step = Exclude<PresetsFailure, 'list' | null>;
type Outcome<T> = { data: T } | { error: string };

export interface FretboardPresetsApi {
  presets: FretboardPreset[];
  /** True until the first list call settled, so "empty" is not shown too early. */
  isLoading: boolean;
  isPending: boolean;
  /** The last failed step, or null. Cleared by the next successful attempt. */
  failure: PresetsFailure;
  save: (name: string) => Promise<boolean>;
  remove: (preset: FretboardPreset) => void;
  /** Repeats whatever failed last (list or delete). */
  retry: () => void;
  dismiss: () => void;
}

/** Saved presets of the signed-in user. No action error is swallowed: each one sets `failure`. */
export function useFretboardPresets(query: string): FretboardPresetsApi {
  const [presets, setPresets] = useState<FretboardPreset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPending, setIsPending] = useState(false);
  const [failure, setFailure] = useState<PresetsFailure>(null);
  const [lastRemoved, setLastRemoved] = useState<FretboardPreset | null>(null);

  const load = useCallback(() => {
    setIsLoading(true);
    listFretboardPresets()
      .then((result) => {
        if ('error' in result) throw new Error(result.error);
        setPresets(result.presets);
        setFailure(null);
      })
      .catch(() => setFailure('list'))
      .finally(() => setIsLoading(false));
  }, []);

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    load();
  }, [load]);
  /* eslint-enable react-hooks/set-state-in-effect */

  /** Runs one mutation; a refusal and a thrown error both end in `failure = step`. */
  const attempt = useCallback(
    async <T>(step: Step, action: () => Promise<Outcome<T>>, apply: (item: T) => void) => {
      setIsPending(true);
      try {
        const result = await action();
        if ('error' in result) throw new Error(result.error);
        apply(result.data);
        setFailure(null);
        return true;
      } catch {
        setFailure(step);
        return false;
      } finally {
        setIsPending(false);
      }
    },
    []
  );

  const save = useCallback(
    (name: string) =>
      attempt(
        'save',
        () => saveFretboardPreset({ name, query }),
        (created) => setPresets((prev) => [created, ...prev])
      ),
    [attempt, query]
  );

  const remove = useCallback(
    (preset: FretboardPreset) => {
      setLastRemoved(preset);
      void attempt(
        'remove',
        () => deleteFretboardPreset(preset.id),
        () => setPresets((prev) => prev.filter((p) => p.id !== preset.id))
      );
    },
    [attempt]
  );

  const retry = useCallback(() => {
    if (failure === 'remove' && lastRemoved) return remove(lastRemoved);
    setFailure(null);
    load();
  }, [failure, lastRemoved, remove, load]);

  const dismiss = useCallback(() => setFailure(null), []);

  return { presets, isLoading, isPending, failure, save, remove, retry, dismiss };
}
