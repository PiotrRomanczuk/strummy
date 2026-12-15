import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { DebugSection } from './DebugSection';
import type { CronJobStatus } from '@/types/health';

interface CronStatusPanelProps {
  crons: CronJobStatus[];
}

const TRIGGER_KEY: Record<CronJobStatus['trigger'], string> = {
  'vercel-cron': 'vercelCron',
  'via-dispatcher': 'viaDispatcher',
  manual: 'manual',
};

const TRIGGER_CLASS: Record<CronJobStatus['trigger'], string> = {
  'vercel-cron':
    'border-[color-mix(in_srgb,var(--success)_25%,var(--card))] bg-[color-mix(in_srgb,var(--success)_12%,var(--card))] text-[var(--success)]',
  'via-dispatcher': 'border-[var(--rule)] bg-[var(--ivory)] text-[var(--ink-3)]',
  manual: 'border-[var(--gold-dim)] bg-[var(--gold-tint)] text-[var(--gold-2)]',
};

const ROW_GRID = 'md:grid md:grid-cols-[1.2fr_1.6fr_9rem_8rem] md:items-center md:gap-4';

export function CronStatusPanel({ crons }: CronStatusPanelProps) {
  const t = useTranslations('AdminDebug.cron');

  return (
    <DebugSection title={t('title')} count={crons.length}>
      <div className="overflow-hidden rounded-xl border border-[var(--rule)] bg-card">
        <div
          className={cn(
            ROW_GRID,
            'hidden border-b border-[var(--rule)] px-4 py-2 text-xs font-medium text-[var(--ink-3)] md:grid'
          )}
        >
          <span>{t('task')}</span>
          <span>{t('path')}</span>
          <span>{t('trigger')}</span>
          <span>{t('schedule')}</span>
        </div>
        <ul>
          {crons.map((cron) => (
            <li
              key={cron.path}
              className={cn(
                ROW_GRID,
                'flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-[var(--rule)] px-4 py-2.5 last:border-0'
              )}
            >
              <span className="text-sm font-medium">{cron.name}</span>
              <span className="w-full break-all font-[family-name:var(--mono)] text-xs text-[var(--ink-3)] md:w-auto">
                {cron.path}
              </span>
              <span
                className={cn(
                  'inline-flex w-fit rounded-full border px-2 py-0.5 text-xs font-medium',
                  TRIGGER_CLASS[cron.trigger]
                )}
              >
                {t(`triggers.${TRIGGER_KEY[cron.trigger]}`)}
              </span>
              <code className="font-[family-name:var(--mono)] text-xs text-[var(--ink-3)]">
                {cron.schedule}
              </code>
            </li>
          ))}
        </ul>
      </div>
    </DebugSection>
  );
}
