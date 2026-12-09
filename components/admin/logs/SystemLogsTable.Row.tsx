'use client';

import { useState } from 'react';
import { useFormatter, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SystemLogRow } from '@/lib/services/system-logs-queries';

import { LEVEL_CLASS, logDetailBlocks, logDetailsText } from './system-logs.helpers';

const MONO = 'font-[family-name:var(--mono)]';
const EYEBROW = `${MONO} mt-3 text-[11px] uppercase tracking-[.1em] text-[var(--ink-4)]`;
const BLOCK = `${MONO} mt-1 whitespace-pre-wrap break-words rounded-md border border-[var(--rule)] bg-[var(--card)] p-2.5 text-[11px] text-[var(--ink-2)]`;

type Props = { row: SystemLogRow };

export const SystemLogsTableRow = ({ row }: Props) => {
  const t = useTranslations('SystemLogs');
  const format = useFormatter();
  const [isOpen, setIsOpen] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const blocks = logDetailBlocks(row);

  const copy = async () => {
    if (!blocks) return;
    await navigator.clipboard.writeText(logDetailsText(blocks));
    setIsCopied(true);
  };

  return (
    <li
      data-testid={`system-log-${row.id}`}
      className="overflow-hidden rounded-[10px] border border-[var(--rule)] bg-[var(--card)] md:rounded-none md:border-0 md:border-t md:first:border-t-0"
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3 md:flex-nowrap md:px-[22px]">
        <span
          className={cn(
            MONO,
            'min-w-[88px] text-[11px] uppercase tracking-[.1em]',
            LEVEL_CLASS[row.level]
          )}
        >
          {t(`levels.${row.level}`)}
        </span>
        <span className={cn(MONO, 'ml-auto text-[11px] text-[var(--ink-4)] md:ml-0')}>
          {format.dateTime(new Date(row.occurredAt), {
            day: 'numeric',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23',
            timeZone: 'Europe/Warsaw',
          })}
        </span>
        <span
          className={cn(
            MONO,
            'w-full break-all text-[11px] text-[var(--ink-3)] md:w-auto md:max-w-[220px]'
          )}
        >
          {row.prefix}
        </span>
        <span className="w-full text-[13px] text-[var(--ink)] md:w-auto md:flex-1">
          {row.message}
        </span>
        {blocks && (
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setIsOpen((open) => !open)}
            className={cn(
              MONO,
              'min-h-11 text-[11px] uppercase tracking-[.1em] text-[var(--gold-2)] md:ml-auto md:min-h-0'
            )}
          >
            {t('details')} {isOpen ? '▴' : '▾'}
          </button>
        )}
      </div>
      {blocks && isOpen && (
        <div className="border-t border-[var(--rule)] bg-[var(--paper)] px-4 py-3.5 md:px-[22px]">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12px] text-[var(--ink-4)]">
            <span>
              {t('request')}{' '}
              <span className={cn(MONO, 'break-all text-[var(--ink-3)]')}>
                {blocks.requestId ?? '—'}
              </span>
            </span>
            <span>
              {t('profile')}{' '}
              <span className={cn(MONO, 'break-all text-[var(--ink-3)]')}>
                {blocks.profileId ?? '—'}
              </span>
            </span>
            <Button variant="outline" size="sm" className="ml-auto" onClick={copy}>
              {isCopied ? t('copied') : t('copy')}
            </Button>
          </div>
          {blocks.context && (
            <>
              <div className={EYEBROW}>{t('context')}</div>
              <pre className={BLOCK}>{blocks.context}</pre>
            </>
          )}
          {blocks.error && (
            <>
              <div className={EYEBROW}>{t('error')}</div>
              <pre className={BLOCK}>{blocks.error}</pre>
            </>
          )}
        </div>
      )}
    </li>
  );
};
