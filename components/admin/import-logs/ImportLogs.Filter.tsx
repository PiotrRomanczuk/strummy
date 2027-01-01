'use client';

import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { IMPORT_LOG_FILTERS, type ImportLogFilter } from './import-logs.helpers';

interface Props {
  value: ImportLogFilter;
  counts: Record<ImportLogFilter, number>;
  onChange: (value: ImportLogFilter) => void;
}

/** Status switch with counts: buttons from md up, a select on a phone. */
export function ImportLogsFilter({ value, counts, onChange }: Props) {
  const t = useTranslations('ImportLogs.filter');
  const label = (f: ImportLogFilter) => `${t(f)} (${counts[f]})`;

  return (
    <>
      <div role="group" aria-label={t('label')} className="hidden gap-2 md:flex">
        {IMPORT_LOG_FILTERS.map((f) => (
          <Button
            key={f}
            type="button"
            size="sm"
            variant={value === f ? 'default' : 'outline'}
            aria-pressed={value === f}
            onClick={() => onChange(f)}
          >
            {label(f)}
          </Button>
        ))}
      </div>
      <Select value={value} onValueChange={(next) => onChange(next as ImportLogFilter)}>
        <SelectTrigger aria-label={t('label')} className="w-full md:hidden">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {IMPORT_LOG_FILTERS.map((f) => (
            <SelectItem key={f} value={f}>
              {label(f)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}
