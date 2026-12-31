/**
 * One log line per key and window, with a count of what was left out.
 *
 * Owner decision 2026-12-30 (OpenProject #4324): a refusal is written once per
 * client, path and status in ten minutes, so that a misconfigured client or a
 * scanner cannot fill `system_logs`. The memory is per server instance: with
 * several instances running, the same client can get one line from each.
 */

export const REFUSAL_WINDOW_MS = 10 * 60 * 1000;
/** Keys remembered at once; the oldest leaves first. Bounds memory and the sweep. */
export const MAX_REMEMBERED = 1000;

type Entry<T> = { line: T; startedAt: number; repeated: number };

export type ThrottleOutput<T> = {
  /** Write this line now. `repeatedBefore`: left out for this key in its previous window. */
  first?: { line: T; repeatedBefore: number };
  /** Other keys whose window ended with lines left out: their count would be lost otherwise. */
  summaries: Array<{ line: T; repeated: number }>;
};

export function createRefusalThrottle<T>() {
  // A Map keeps insertion order, and a key is re-inserted when its window
  // starts, so the oldest window is always first.
  const entries = new Map<string, Entry<T>>();

  return function next(key: string, line: T, now = Date.now()): ThrottleOutput<T> {
    const summaries: ThrottleOutput<T>['summaries'] = [];
    let repeatedBefore = 0;

    for (const [oldKey, entry] of entries) {
      if (now - entry.startedAt < REFUSAL_WINDOW_MS) break;
      entries.delete(oldKey);
      if (oldKey === key) repeatedBefore = entry.repeated;
      else if (entry.repeated > 0) summaries.push({ line: entry.line, repeated: entry.repeated });
    }

    const open = entries.get(key);
    if (open) {
      open.repeated += 1;
      return { summaries };
    }

    if (entries.size >= MAX_REMEMBERED) {
      const [oldestKey, oldest] = entries.entries().next().value as [string, Entry<T>];
      entries.delete(oldestKey);
      if (oldest.repeated > 0) summaries.push({ line: oldest.line, repeated: oldest.repeated });
    }
    entries.set(key, { line, startedAt: now, repeated: 0 });
    return { first: { line, repeatedBefore }, summaries };
  };
}
