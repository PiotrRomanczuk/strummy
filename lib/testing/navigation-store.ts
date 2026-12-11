import { useMemo, useSyncExternalStore } from 'react';

/**
 * A tiny stand-in for the address bar, for component tests of screens whose
 * state lives in the query string (`?tab=lessons`). Wire it into a
 * `next/navigation` mock: `push(url)` goes through `applyTestUrl`, and
 * `useSearchParams` re-renders the component when the query changes.
 */
export const TEST_PATHNAME = '/dashboard/users/student-1';

let search = '';
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const setTestSearch = (next: string) => {
  search = next.replace(/^\?/, '');
  listeners.forEach((listener) => listener());
};

export const resetTestSearch = () => setTestSearch('');

/** Takes the query part of a pushed URL (`/path?tab=lessons`). */
export const applyTestUrl = (url: string) => setTestSearch(url.split('?')[1] ?? '');

export const getTestSearch = () => search;

export const useTestSearchParams = () => {
  const current = useSyncExternalStore(subscribe, getTestSearch, getTestSearch);
  return useMemo(() => new URLSearchParams(current), [current]);
};
