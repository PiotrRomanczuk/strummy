'use client';

import {
  ImportLogDate,
  ImportLogMessage,
  ImportLogSong,
  ImportLogStatus,
  useSourceLabel,
} from './ImportLogs.Parts';
import type { AppleShortcutSongImportLog } from './import-logs.types';

/** Phone layout (design v2, 2a): one card per attempt. */
export function ImportLogsCards({ logs }: { logs: AppleShortcutSongImportLog[] }) {
  const sourceLabel = useSourceLabel();
  return (
    <ul className="space-y-2 md:hidden">
      {logs.map((log) => (
        <li
          key={log.id}
          className="rounded-[10px] border border-[var(--rule)] bg-[var(--card)] p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <ImportLogSong log={log} />
            <ImportLogStatus status={log.status} />
          </div>
          <div className="mt-1 text-xs text-muted-foreground">
            <ImportLogDate iso={log.created_at} /> · {sourceLabel(log.source)}
          </div>
          {log.error_message && (
            <div className="mt-1 text-sm text-[var(--ink-3)]">
              <ImportLogMessage log={log} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
