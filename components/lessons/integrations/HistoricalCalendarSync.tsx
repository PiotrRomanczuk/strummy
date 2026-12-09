'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { useCalendarBulkSync } from '../hooks/useCalendarBulkSync';
import { HistoricalCalendarSyncStatus } from './HistoricalCalendarSync.Status';
import { defaultImportStart, toDateInputValue } from './calendar-import.helpers';

const LABEL =
  'font-[family-name:var(--mono)] text-[10px] uppercase tracking-[.12em] text-[var(--ink-4)]';

/** Body of the "Import lessons from history" row: date range, progress, result, error. */
export function HistoricalCalendarSync() {
  const t = useTranslations('Calendar');
  const [startDate, setStartDate] = useState(() => defaultImportStart(new Date()));
  const [endDate, setEndDate] = useState(() => toDateInputValue(new Date()));
  const { isRunning, progress, results, error, startSync, cancelSync } = useCalendarBulkSync();

  return (
    <div className="space-y-3" data-testid="historical-sync">
      <div className="grid grid-cols-2 gap-2">
        <label className="grid gap-1">
          <span className={LABEL}>{t('startDateLabel')}</span>
          <Input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            disabled={isRunning}
            className="font-[family-name:var(--mono)]"
          />
        </label>
        <label className="grid gap-1">
          <span className={LABEL}>{t('endDateLabel')}</span>
          <Input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            disabled={isRunning}
            className="font-[family-name:var(--mono)]"
          />
        </label>
      </div>
      <p className="m-0 text-xs text-[var(--ink-4)]">{t('startDateHint')}</p>

      {isRunning ? (
        <Button size="sm" variant="destructive-outline" onClick={cancelSync}>
          {t('cancelButton')}
        </Button>
      ) : (
        <Button
          size="sm"
          disabled={!startDate || !endDate}
          onClick={() => startSync(startDate, endDate)}
        >
          {t('importButton')}
        </Button>
      )}

      <HistoricalCalendarSyncStatus
        isRunning={isRunning}
        progress={progress}
        results={results}
        error={error}
      />
    </div>
  );
}
