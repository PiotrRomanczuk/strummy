import { useEffect, useState } from 'react';

const CLOCK_CHECK_MS = 30_000;

/** True from the start time on, also when the page was opened before it. */
export const useHasStarted = (scheduledAt: string, renderedAt: number): boolean => {
  const startsAt = new Date(scheduledAt).getTime();
  const [checkedAt, setCheckedAt] = useState(renderedAt);
  const hasStarted = startsAt <= Math.max(checkedAt, renderedAt);

  useEffect(() => {
    if (hasStarted) return;
    const check = () => setCheckedAt(Date.now());
    // At once too: going back can bring a page rendered long ago out of the cache.
    const first = setTimeout(check, 0);
    const timer = setInterval(check, CLOCK_CHECK_MS);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [hasStarted]);

  return hasStarted;
};
