const ZONE = 'Europe/Warsaw';

/** "wt 8 gru, 17:00" — always Polish, in the school's time zone, never the browser's locale. */
export function formatConflictDate(iso: string | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const text = date.toLocaleString('pl-PL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ZONE,
  });
  // "wt., 8 gru, 17:00" -> "wt 8 gru, 17:00" (the design's form)
  return text.replace(/^(\p{L}+)\.?,? /u, '$1 ');
}

/** "6 gru 2026, 09:14" — when a conflict was detected. */
export function formatDetectedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('pl-PL', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: ZONE,
  });
}
