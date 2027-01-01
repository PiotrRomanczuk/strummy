import { studioDay } from '@/lib/utils/studio-day';

/** `with_author` → "with author". */
export const statusLabel = (status: string): string => status.replaceAll('_', ' ');

const REPLACED: Record<string, string> = {
  ł: 'l',
  Ł: 'L',
  '„': '"',
  '”': '"',
  '“': '"',
  '’': "'",
  '‘': "'",
  '–': '-',
  '—': '-',
  '…': '...',
};

/**
 * The text in the letters of the built-in PDF fonts (Latin-1). Those fonts have
 * no "ł" or "ą", and one such letter makes jsPDF garble the whole line, so a
 * letter they lack loses its accent. The spreadsheet keeps the text as it is.
 */
export const toPdfText = (text: string): string =>
  Array.from(text.normalize('NFC'), (char) => {
    if (char <= '\u00ff') return char;
    const plain = REPLACED[char] ?? char.normalize('NFD').replace(/\p{M}/gu, '');
    return plain <= '\u00ff' ? plain : '?';
  }).join('');

/** A download name of plain letters: a header value cannot hold "ł". */
export function exportFileName(studentName: string, format: 'pdf' | 'xlsx', now: Date): string {
  const name = toPdfText(studentName)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `progress-${name || 'student'}-${studioDay(now)}.${format}`;
}
