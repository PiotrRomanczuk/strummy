'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import { IMPORT_LOG_FILTERS, type ImportLogFilter } from './import-logs.helpers';

interface Props {
  value: ImportLogFilter;
  counts: Record<ImportLogFilter, number>;
  onChange: (value: ImportLogFilter) => void;
}

/** Status switch with counts: pills from md up, a select on a phone. */
export function ImportLogsFilter({ value, counts, onChange }: Props) {
  const t = useTranslations('ImportLogs.filter');
  const label = (f: ImportLogFilter) => `${t(f)} (${counts[f]})`;

  return (
    <>
      <div role="group" aria-label={t('label')} className="hidden gap-2 md:flex">
        {IMPORT_LOG_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={value === f}
            onClick={() => onChange(f)}
            className={cn(
              'rounded-full border px-3 py-1.5 text-[13px]',
              value === f
                ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                : 'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:border-[var(--ink-5)]'
            )}
          >
            {label(f)}
          </button>
        ))}
      </div>
      <select
        aria-label={t('label')}
        value={value}
        onChange={(e) => onChange(e.target.value as ImportLogFilter)}
        className="h-11 w-full rounded-[10px] border border-[var(--rule)] bg-[var(--card)] px-3 text-sm md:hidden"
      >
        {IMPORT_LOG_FILTERS.map((f) => (
          <option key={f} value={f}>
            {label(f)}
          </option>
        ))}
      </select>
    </>
  );
}
