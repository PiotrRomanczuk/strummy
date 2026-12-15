import type { StatusTone } from '@/lib/utils/status-dictionary';
import type { AppleShortcutSongImportLog } from './import-logs.types';

export type ImportLogStatus = AppleShortcutSongImportLog['status'];
export type ImportLogSource = AppleShortcutSongImportLog['source'];
export type ImportLogFilter = 'all' | ImportLogStatus;

export const IMPORT_LOG_FILTERS: readonly ImportLogFilter[] = [
  'all',
  'success',
  'duplicate',
  'error',
];

const STATUS_TONES: Record<ImportLogStatus, StatusTone> = {
  success: 'ok',
  duplicate: 'neutral',
  error: 'danger',
};

const KNOWN_STATUSES: readonly string[] = ['success', 'duplicate', 'error'];
const KNOWN_SOURCES: readonly string[] = ['shortcut', 'api', 'debug-page'];

/** Badge tone of a status; an unknown value (the column is plain text) is neutral. */
export function statusTone(status: string): StatusTone {
  return STATUS_TONES[status as ImportLogStatus] ?? 'neutral';
}

/** Key under `ImportLogs.status`, or null for a value the UI has no label for. */
export function statusKey(status: string): ImportLogStatus | null {
  return KNOWN_STATUSES.includes(status) ? (status as ImportLogStatus) : null;
}

/** Key under `ImportLogs.source`, or null for an unknown source. */
export function sourceKey(source: string): ImportLogSource | null {
  return KNOWN_SOURCES.includes(source) ? (source as ImportLogSource) : null;
}

export function filterLogs(
  logs: AppleShortcutSongImportLog[],
  filter: ImportLogFilter
): AppleShortcutSongImportLog[] {
  return filter === 'all' ? logs : logs.filter((log) => log.status === filter);
}

export function countByFilter(logs: AppleShortcutSongImportLog[]): Record<ImportLogFilter, number> {
  const counts: Record<ImportLogFilter, number> = {
    all: logs.length,
    success: 0,
    duplicate: 0,
    error: 0,
  };
  for (const log of logs) {
    if (log.status in counts) counts[log.status] += 1;
  }
  return counts;
}

/** Song, date, status, source, message. */
export const IMPORT_LOG_TEMPLATE = 'minmax(0, 1.4fr) 150px 120px 110px minmax(0, 2fr)';

/** Column sort, kept in the `?sort=` param: `key` ascending, `-key` descending. */
export type ImportLogSort =
  'created_at' | '-created_at' | 'song_title' | '-song_title' | 'status' | '-status';

export const IMPORT_LOG_SORT_PAIRS = {
  date: ['created_at', '-created_at'],
  song: ['song_title', '-song_title'],
  status: ['status', '-status'],
} as const satisfies Record<string, readonly [ImportLogSort, ImportLogSort]>;

const SORTS: readonly string[] = Object.values(IMPORT_LOG_SORT_PAIRS).flat();

/** Newest first unless the URL names a known sort. */
export function parseImportLogSort(value: string | null): ImportLogSort {
  return value && SORTS.includes(value) ? (value as ImportLogSort) : '-created_at';
}

export function sortImportLogs(
  logs: AppleShortcutSongImportLog[],
  sort: ImportLogSort
): AppleShortcutSongImportLog[] {
  const isDesc = sort.startsWith('-');
  const key = isDesc ? sort.slice(1) : sort;
  const sorted = [...logs].sort((a, b) =>
    getImportLogSortValue(a, key).localeCompare(getImportLogSortValue(b, key))
  );
  return isDesc ? sorted.reverse() : sorted;
}

export function getImportLogSortValue(log: AppleShortcutSongImportLog, key: string): string {
  if (key === 'song_title') return log.song_title ?? '';
  if (key === 'status') return log.status;
  return log.created_at;
}

/** "6 gru, 17:40" in the active locale, always in Warsaw time (no hydration drift). */
export function formatLogDate(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Warsaw',
  }).format(new Date(iso));
}
