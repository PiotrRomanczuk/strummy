'use client';

import { DataListCell, DataListRow, DataListTitle } from '@/components/shared/DataList';
import {
  ImportLogDate,
  ImportLogMessage,
  ImportLogSong,
  ImportLogStatus,
  useSourceLabel,
} from './ImportLogs.Parts';
import { IMPORT_LOG_TEMPLATE } from './import-logs.helpers';
import type { AppleShortcutSongImportLog } from './import-logs.types';

export function ImportLogsTableRow({ log }: { log: AppleShortcutSongImportLog }) {
  const sourceLabel = useSourceLabel();
  return (
    <DataListRow
      template={IMPORT_LOG_TEMPLATE}
      dense
      mobileSplit
      mobileTrail={<ImportLogStatus status={log.status} />}
      mobileMeta={
        <>
          <ImportLogDate iso={log.created_at} /> · {sourceLabel(log.source)}
          {log.error_message && (
            <span className="mt-1 block">
              <ImportLogMessage log={log} />
            </span>
          )}
        </>
      }
    >
      <DataListTitle>
        <ImportLogSong log={log} />
      </DataListTitle>
      <DataListCell mono>
        <ImportLogDate iso={log.created_at} />
      </DataListCell>
      <DataListCell>
        <ImportLogStatus status={log.status} />
      </DataListCell>
      <DataListCell>{sourceLabel(log.source)}</DataListCell>
      <DataListCell>
        <ImportLogMessage log={log} />
      </DataListCell>
    </DataListRow>
  );
}
