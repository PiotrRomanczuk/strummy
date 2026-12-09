'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

import { LOG_LEVELS } from './system-logs.helpers';

const CONTROL =
  'min-h-11 rounded-md border border-[var(--rule)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--ink)] md:min-h-0';

type Props = { level: string; onChange: (value: string) => void };

export const SystemLogsLevelControl = ({ level, onChange }: Props) => {
  const t = useTranslations('SystemLogs');
  return (
    <>
      <div
        role="group"
        aria-label={t('levelLabel')}
        className="hidden rounded-md border border-[var(--rule)] bg-[var(--card)] p-0.5 md:flex"
      >
        {['', ...LOG_LEVELS].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={level === value}
            onClick={() => onChange(value)}
            className={cn(
              'rounded px-3 py-1.5 text-[12px]',
              level === value ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-[var(--ink-3)]'
            )}
          >
            {t(value === '' ? 'levels.all' : `levels.${value}`)}
          </button>
        ))}
      </div>
      <select
        aria-label={t('levelLabel')}
        value={level}
        onChange={(e) => onChange(e.target.value)}
        className={cn(CONTROL, 'w-full md:hidden')}
      >
        <option value="">{t('levels.allLevels')}</option>
        {LOG_LEVELS.map((value) => (
          <option key={value} value={value}>
            {t(`levels.${value}`)}
          </option>
        ))}
      </select>
    </>
  );
};
