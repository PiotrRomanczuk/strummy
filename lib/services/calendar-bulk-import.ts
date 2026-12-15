export interface MonthChunk {
  start: Date;
  end: Date;
  label: string;
}

/**
 * Generate month-boundary chunks between two dates for paginated fetching.
 */
export function generateMonthChunks(startDate: Date, endDate: Date): MonthChunk[] {
  const chunks: MonthChunk[] = [];
  const current = new Date(startDate.getFullYear(), startDate.getMonth(), 1);

  while (current < endDate) {
    const monthStart = new Date(current);
    const monthEnd = new Date(current.getFullYear(), current.getMonth() + 1, 0, 23, 59, 59, 999);
    const effectiveEnd = monthEnd > endDate ? endDate : monthEnd;

    chunks.push({
      start: monthStart,
      end: effectiveEnd,
      label: monthStart.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
    });

    current.setMonth(current.getMonth() + 1);
  }

  return chunks;
}

/** The Warsaw calendar day (YYYY-MM-DD) of an instant — the day billing counts in. */
function warsawDay(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date(iso));
}

/**
 * Status of an imported lesson. A future one is SCHEDULED. A past one is
 * COMPLETED only when the balance does not count it (no billing start, or
 * before it): one the balance would charge stays SCHEDULED and waits for the
 * teacher's "took place" on the dashboard, like any other past lesson.
 */
export function determineLessonStatus(
  eventStartTime: string,
  billingStartOn: string | null = null,
  now: Date = new Date()
): 'COMPLETED' | 'SCHEDULED' {
  if (new Date(eventStartTime) >= now) return 'SCHEDULED';
  if (billingStartOn && warsawDay(eventStartTime) >= billingStartOn) return 'SCHEDULED';
  return 'COMPLETED';
}
