'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

import { logDetailsText, type LogDetailBlocks } from './system-logs.helpers';

const MONO = 'font-[family-name:var(--mono)]';
const EYEBROW = `${MONO} mt-3 text-[11px] uppercase tracking-[.1em] text-[var(--ink-4)]`;
const BLOCK = `${MONO} mt-1 whitespace-pre-wrap break-words rounded-md border border-[var(--rule)] bg-[var(--card)] p-2.5 text-[11px] text-[var(--ink-2)]`;

export const SystemLogsRowDetails = ({ blocks }: { blocks: LogDetailBlocks }) => {
  const t = useTranslations('SystemLogs');
  const [isCopied, setIsCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(logDetailsText(blocks));
    setIsCopied(true);
  };

  return (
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
  );
};
