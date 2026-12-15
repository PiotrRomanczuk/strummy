'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';

import { StatusBadge } from '@/components/shared/StatusBadge';
import { formatLogDate, sourceKey, statusKey, statusTone } from './import-logs.helpers';
import type { AppleShortcutSongImportLog } from './import-logs.types';

type Log = AppleShortcutSongImportLog;

export function ImportLogStatus({ status }: { status: string }) {
  const t = useTranslations('ImportLogs.status');
  const key = statusKey(status);
  return (
    <StatusBadge
      status={status}
      tone={statusTone(status)}
      labelMap={key ? { [status]: t(key) } : undefined}
    />
  );
}

export function useSourceLabel() {
  const t = useTranslations('ImportLogs.source');
  return (source: string) => {
    const key = sourceKey(source);
    return key ? t(key) : source;
  };
}

export function ImportLogDate({ iso }: { iso: string }) {
  const locale = useLocale();
  return <>{formatLogDate(iso, locale)}</>;
}

export function ImportLogSong({ log }: { log: Log }) {
  const t = useTranslations('ImportLogs');
  if (!log.song_title) return <span className="text-muted-foreground">{t('none')}</span>;
  return (
    <div className="flex flex-col">
      {log.song_id ? (
        <Link
          href={`/dashboard/songs/${log.song_id}`}
          className="font-medium text-foreground underline-offset-4 hover:underline"
        >
          {log.song_title}
        </Link>
      ) : (
        <span className="font-medium">{log.song_title}</span>
      )}
      {log.song_artist && <span className="text-xs text-muted-foreground">{log.song_artist}</span>}
    </div>
  );
}

/** Message of the attempt; the HTTP code follows an error. Empty gives a dash. */
export function ImportLogMessage({ log }: { log: Log }) {
  const t = useTranslations('ImportLogs');
  if (!log.error_message) return <span className="text-muted-foreground">{t('none')}</span>;
  return (
    <span title={log.error_message}>
      {log.error_message}
      {log.status === 'error' && log.http_status != null && (
        <span className="ml-1 font-mono text-muted-foreground">({log.http_status})</span>
      )}
    </span>
  );
}
