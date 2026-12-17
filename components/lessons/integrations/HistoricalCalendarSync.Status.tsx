import { useTranslations } from 'next-intl';

import { Progress } from '@/components/ui/progress';

type Props = {
  isRunning: boolean;
  progress: { currentMonth: string; monthIndex: number; totalMonths: number } | null;
  results: { imported: number; skipped: number; errors: number } | null;
  error: string | null;
};

/** Progress bar while importing, then the result or the error. */
export function HistoricalCalendarSyncStatus({ isRunning, progress, results, error }: Props) {
  const t = useTranslations('Calendar');
  const percent =
    progress && progress.totalMonths > 0
      ? Math.round((progress.monthIndex / progress.totalMonths) * 100)
      : 0;
  return (
    <>
      {isRunning && progress && (
        <div data-testid="historical-sync-progress">
          <Progress value={percent} />
          <p className="m-0 mt-1 text-[13px] text-[var(--ink-3)]">
            {t('processingMonth', { month: progress.currentMonth })}{' '}
            {t('monthOf', { index: progress.monthIndex, total: progress.totalMonths })}
          </p>
        </div>
      )}

      {results && !isRunning && (
        <p
          role="status"
          className="m-0 rounded-[10px] border border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_12%,transparent)] px-3 py-2.5 text-[13px] text-[var(--ink)]"
        >
          {t('importDone', {
            imported: results.imported,
            skipped: results.skipped,
            errors: results.errors,
          })}
        </p>
      )}

      {error && !isRunning && (
        <p
          role="alert"
          className="m-0 rounded-[10px] border border-[var(--danger)] bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] px-3 py-2.5 text-[13px] text-[var(--ink)]"
        >
          {error}
        </p>
      )}
    </>
  );
}
