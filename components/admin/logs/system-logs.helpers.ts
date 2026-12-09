import type { SystemLogRow } from '@/lib/services/system-logs-queries';

export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

/** Level colours come from the theme tokens (warn = gold, never a literal). */
export const LEVEL_CLASS: Record<SystemLogRow['level'], string> = {
  debug: 'text-[var(--ink-4)]',
  info: 'text-[var(--ink-3)]',
  warn: 'text-[var(--gold-2)]',
  error: 'text-[var(--danger)]',
};

export type LogDetailBlocks = {
  requestId: string | null;
  profileId: string | null;
  context: string | null;
  error: string | null;
};

export function logDetailBlocks(row: SystemLogRow): LogDetailBlocks | null {
  const hasContext = row.context && Object.keys(row.context).length > 0;
  const blocks: LogDetailBlocks = {
    requestId: row.requestId,
    profileId: row.profileId,
    context: hasContext ? JSON.stringify(row.context, null, 2) : null,
    error: row.error
      ? `${row.error.type ?? 'Error'}: ${row.error.message ?? ''}` +
        (row.error.stack ? `\n${row.error.stack}` : '')
      : null,
  };
  return blocks.requestId || blocks.profileId || blocks.context || blocks.error ? blocks : null;
}

/** Plain text of what the details panel shows, for the "Copy" button. */
export function logDetailsText(blocks: LogDetailBlocks): string {
  const parts: string[] = [];
  if (blocks.requestId) parts.push(`requestId: ${blocks.requestId}`);
  if (blocks.profileId) parts.push(`profileId: ${blocks.profileId}`);
  if (blocks.context) parts.push(`context: ${blocks.context}`);
  if (blocks.error) parts.push(`error: ${blocks.error}`);
  return parts.join('\n\n');
}
