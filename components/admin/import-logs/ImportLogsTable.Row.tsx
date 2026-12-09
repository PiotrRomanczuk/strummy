'use client';

import { TableCell, TableRow } from '@/components/ui/table';
import {
  ImportLogDate,
  ImportLogMessage,
  ImportLogSong,
  ImportLogStatus,
  useSourceLabel,
} from './ImportLogs.Parts';
import type { AppleShortcutSongImportLog } from './import-logs.types';

export function ImportLogsTableRow({ log }: { log: AppleShortcutSongImportLog }) {
  const sourceLabel = useSourceLabel();
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap font-mono text-sm">
        <ImportLogDate iso={log.created_at} />
      </TableCell>
      <TableCell>
        <ImportLogSong log={log} />
      </TableCell>
      <TableCell>
        <ImportLogStatus status={log.status} />
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">{sourceLabel(log.source)}</TableCell>
      <TableCell className="max-w-xs truncate text-sm text-[var(--ink-3)]">
        <ImportLogMessage log={log} />
      </TableCell>
    </TableRow>
  );
}
