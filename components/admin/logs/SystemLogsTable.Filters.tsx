'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { useLogFilters } from './useLogFilters';
import { SystemLogsLevelControl } from './SystemLogsTable.Level';

const CONTROL =
  'min-h-11 rounded-md border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--ink)] md:min-h-0';

type Props = { level: string; prefix: string };

export const SystemLogsFilters = ({ level, prefix }: Props) => {
  const t = useTranslations('SystemLogs');
  const { text, hasFilter, apply, onText, clear } = useLogFilters(level, prefix);

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-2">
        <SystemLogsLevelControl
          level={level}
          onChange={(value) => apply({ level: value, prefix: text.trim() })}
        />
        <input
          type="text"
          aria-label={t('prefixLabel')}
          value={text}
          onChange={(e) => onText(e.target.value)}
          placeholder={t('prefixPlaceholder')}
          className={cn(
            CONTROL,
            'w-full font-[family-name:var(--mono)] md:w-auto md:min-w-[240px] md:flex-1'
          )}
        />
        {hasFilter && (
          <button
            type="button"
            onClick={clear}
            className="min-h-11 px-2 text-[13px] text-[var(--gold-2)] md:min-h-0"
          >
            {t('clear')}
          </button>
        )}
      </div>
      <p className="mt-2 text-[12px] text-[var(--ink-4)]">{t('prefixHint')}</p>
    </div>
  );
};
