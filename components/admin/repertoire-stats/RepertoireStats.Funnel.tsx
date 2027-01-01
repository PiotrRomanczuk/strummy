import { getTranslations } from 'next-intl/server';

import { Progress } from '@/components/ui/progress';
import type { Coverage } from '@/lib/repertoire-stats/coverage';

import { StatsCard, StatsLabel } from './RepertoireStatsPrimitives';

/** The transcription target: every repertoire recording song2logic can study (2026-11). */
export const TRANSCRIPTION_TARGET = 360;

type Step = {
  id: 'all' | 'link' | 'analysis' | 'transcription';
  count: number;
  missing: number | null;
};

/** A thin gold bar; the whole repertoire row is ink. The fill is at least 1% so that 9 of 468 still shows. */
const BAR = 'h-1.5 bg-[var(--rule-2)]';
const GOLD = '[&>[data-slot=progress-indicator]]:bg-[var(--gold)]';
const INK = '[&>[data-slot=progress-indicator]]:bg-[var(--ink)]';

/**
 * Data coverage as steps on one 0–total axis. Not a strict funnel: an analysis can come from a recording found
 * elsewhere, so there are more analyses than links. Each step reads label left, "count · percent" right, bar below
 * (beside the label from `md`); the target is text beside the count of what is missing, never drawn over the bar.
 */
export async function RepertoireStatsFunnel({ coverage }: { coverage: Coverage }) {
  const t = await getTranslations('RepertoireStats.funnel');
  const { total } = coverage;
  const steps: Step[] = [
    { id: 'all', count: total, missing: null },
    { id: 'link', count: coverage.withLink, missing: total - coverage.withLink },
    { id: 'analysis', count: coverage.withAnalysis, missing: total - coverage.withAnalysis },
    {
      id: 'transcription',
      count: coverage.withTranscription,
      missing: coverage.gaps.transcription.length,
    },
  ];
  const percent = (count: number) => (total ? Math.round((count / total) * 100) : 0);
  return (
    <StatsCard className="p-5 md:p-6">
      <h2>
        <StatsLabel>{t('title')}</StatsLabel>
      </h2>
      <div className="mt-4 space-y-4">
        {steps.map((step) => (
          <div
            key={step.id}
            className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 md:grid-cols-[190px_minmax(0,1fr)_110px] md:gap-x-6 ${step.id === 'all' ? 'max-md:hidden' : ''}`}
          >
            <div className="min-w-0 text-[14.5px] font-medium md:col-start-1 md:row-start-1">
              {t(`step.${step.id}`)}
            </div>
            <div className="whitespace-nowrap text-right font-mono text-[13px] md:col-start-3 md:row-span-2 md:row-start-1 md:self-center">
              {step.count} · {percent(step.count)}%
            </div>
            <Progress
              value={Math.max(percent(step.count), step.count > 0 ? 1 : 0)}
              aria-label={t(`step.${step.id}`)}
              className={`col-span-2 md:col-span-1 md:col-start-2 md:row-span-2 md:row-start-1 md:self-center ${BAR} ${step.id === 'all' ? INK : GOLD}`}
            />
            {step.missing !== null && (
              <div className="col-span-2 text-[12.5px] text-[var(--ink-3)] md:col-span-1 md:col-start-1 md:row-start-2">
                <span>{t(`missing.${step.id}`, { count: step.missing })}</span>
                {step.id === 'transcription' && (
                  <span> · {t('target', { count: TRANSCRIPTION_TARGET })}</span>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {coverage.analysedWithoutLink > 0 && (
        <p className="mt-4 text-[12.5px] text-[var(--ink-4)]">
          {t('elsewhere', { count: coverage.analysedWithoutLink })}
        </p>
      )}
      <p className="mt-3 text-[12.5px] text-[var(--ink-3)]">{t('axis', { total })}</p>
    </StatsCard>
  );
}
