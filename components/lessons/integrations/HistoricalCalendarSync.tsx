'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { useCalendarBulkSync } from '../hooks/useCalendarBulkSync';
import { HistoricalCalendarSyncStatus } from './HistoricalCalendarSync.Status';
import { defaultImportStart, toDateInputValue } from './calendar-import.helpers';

/** Body of the "Import lessons from history" row: date range, progress, result, error. */
export function HistoricalCalendarSync() {
  const t = useTranslations('Calendar');
  const [startDate, setStartDate] = useState(() => defaultImportStart(new Date()));
  const [endDate, setEndDate] = useState(() => toDateInputValue(new Date()));
  const { isRunning, progress, results, error, startSync, cancelSync } = useCalendarBulkSync();

  return (
    <div className="space-y-3" data-testid="historical-sync">
      <div className="grid grid-cols-2 gap-2">
        <div className="grid gap-1">
          <Label htmlFor="historical-sync-start">{t('startDateLabel')}</Label>
          <Input
            id="historical-sync-start"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            disabled={isRunning}
            className="font-[family-name:var(--mono)]"
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="historical-sync-end">{t('endDateLabel')}</Label>
          <Input
            id="historical-sync-end"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            disabled={isRunning}
            className="font-[family-name:var(--mono)]"
          />
        </div>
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
