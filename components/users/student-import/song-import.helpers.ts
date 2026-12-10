import type { CsvSongImportRowResult, CsvSongRow } from '@/schemas/CsvSongImportSchema';

const EURO_DATE = /^\d{2}\.\d{2}\.\d{4}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `2026-01-22` → `22.01.2026`; anything else is returned trimmed (the server rejects a bad date). */
export function toEuropeanDate(raw: string): string {
  const trimmed = raw.trim();
  if (ISO_DATE.test(trimmed)) {
    const [y, m, d] = trimmed.split('-');
    return `${d}.${m}.${y}`;
  }
  return trimmed;
}

/** One line of the list: `Title`, `Title, Date` or `Title, Author, Date`. Blank lines and `#` comments are skipped. */
export function parseLine(line: string): CsvSongRow | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return null;
  const parts = trimmed.split(',').map((p) => p.trim());

  if (parts.length === 1) return { title: parts[0], author: '', date: '' };

  const lastPart = parts[parts.length - 1];
  const isDate = EURO_DATE.test(lastPart) || ISO_DATE.test(lastPart);

  if (isDate) {
    const date = toEuropeanDate(lastPart);
    if (parts.length === 2) return { title: parts[0], author: '', date };
    return { title: parts[0], author: parts.slice(1, -1).join(', '), date };
  }

  if (parts.length === 2) return { title: parts[0], author: parts[1], date: '' };
  return { title: parts[0], author: parts.slice(1).join(', '), date: '' };
}

/** The whole pasted list as rows. */
export function parseSongList(text: string): CsvSongRow[] {
  return text
    .split('\n')
    .map(parseLine)
    .filter((row): row is CsvSongRow => row !== null);
}

/** How many rows become lessons (they have a date) and how many go straight to the repertoire. */
export function countRoutes(rows: CsvSongRow[]): { lessons: number; repertoire: number } {
  const lessons = rows.filter((row) => row.date).length;
  return { lessons, repertoire: rows.length - lessons };
}

export type MatchLabelKey = 'matched' | 'low_confidence' | 'new';

/** The server's `matchStatus` is a code; the screen shows words (translation key under `SongImport.match`). */
export function matchLabelKey(status: CsvSongImportRowResult['matchStatus']): MatchLabelKey {
  return status === 'matched' || status === 'low_confidence' ? status : 'new';
}

/** The server words a bad date in English; the one message a teacher is likely to meet is shown in Polish. */
export function rowErrorParts(
  error: string
): { key: 'invalidDate'; date: string } | { key: null; text: string } {
  const invalidDate = /^Invalid date: (.+)$/.exec(error);
  return invalidDate ? { key: 'invalidDate', date: invalidDate[1] } : { key: null, text: error };
}
