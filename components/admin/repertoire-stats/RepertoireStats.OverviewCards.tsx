import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
import { getTranslations } from 'next-intl/server';

import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import type { RuleSummary } from '@/lib/data-quality/quality.types';
import { beatsPerBarOf } from '@/lib/repertoire-stats/coverage';
import type { QualityReportInput } from '@/lib/repertoire-stats/quality-list';
import type { RepertoireSong } from '@/lib/repertoire-stats/repertoire-song';

import { StatsCard, StatsLabel } from './RepertoireStatsPrimitives';

const GOLD_BAR = 'h-1.5 bg-[var(--rule-2)] [&>[data-slot=progress-indicator]]:bg-[var(--gold)]';
const PILL = 'border-transparent px-2 py-0.5 font-mono text-[11px] font-medium';
const GO_ON =
  'mt-3 inline-flex text-[14px] items-center gap-1.5 text-[var(--gold-2)] max-md:min-h-11';

type HeadlineProps = {
  label: string;
  value: number;
  unit: string;
  lines: string[];
  href: string;
  action: string;
};

/** A headline number with its explanation and a way into the view behind it. */
export function OverviewHeadline({ label, value, unit, lines, href, action }: HeadlineProps) {
  return (
    <StatsCard className="p-5">
      <h2>
        <StatsLabel>{label}</StatsLabel>
      </h2>
      <div className="mb-0.5 mt-1.5 font-serif text-[30px] font-medium">
        {value}{' '}
        <span className="font-sans text-[14px] font-normal text-[var(--ink-3)]">{unit}</span>
      </div>
      {lines.map((line) => (
        <div key={line} className="text-[12.5px] text-[var(--ink-3)]">
          {line}
        </div>
      ))}
      <Link href={href} className={GO_ON}>
        {action}
        <ArrowRight aria-hidden className="size-3.5" />
      </Link>
    </StatsCard>
  );
}

/** The quality score in one card: the average out of 100, how many songs sit in each band, the way to the queue. */
export async function OverviewQuality({
  report,
  href,
}: {
  report: QualityReportInput;
  href: string;
}) {
  const [t, dq] = await Promise.all([
    getTranslations('RepertoireStats.overview'),
    getTranslations('DataQuality'),
  ]);
  const { bands, averageScore } = report.quality;
  return (
    <StatsCard className="p-5">
      <h2>
        <StatsLabel>{t('qualityLabel')}</StatsLabel>
      </h2>
      <div className="mt-2 flex items-baseline gap-2.5">
        <span className="font-serif text-[44px] font-medium leading-none">{averageScore}</span>
        <span className="text-[13px] text-[var(--ink-3)]">{t('qualityUnit')} / 100</span>
      </div>
      <div className="mt-3.5 flex flex-wrap gap-1.5">
        <Badge className={`${PILL} bg-[var(--success)]/15 text-[var(--success)]`}>
          {dq('bandGood')} {bands.good}
        </Badge>
        <Badge className={`${PILL} bg-[var(--gold-tint)] text-[var(--gold-2)]`}>
          {dq('bandFair')} {bands.fair}
        </Badge>
        <Badge className={`${PILL} bg-[var(--danger)]/15 text-[var(--danger)]`}>
          {dq('bandPoor')} {bands.poor}
        </Badge>
      </div>
      <Link href={href} className={GO_ON}>
        {t('seeQuality')}
        <ArrowRight aria-hidden className="size-3.5" />
      </Link>
    </StatsCard>
  );
}

type ShortfallsProps = {
  rules: RuleSummary[];
  hrefOf: (ruleId: string) => string;
  csv: string;
};

/** The rules most songs fail, heaviest first: each row opens the quality view filtered to that rule. */
export async function OverviewShortfalls({ rules, hrefOf, csv }: ShortfallsProps) {
  const [t, dq, gaps] = await Promise.all([
    getTranslations('RepertoireStats.overview'),
    getTranslations('DataQuality'),
    getTranslations('RepertoireStats.gaps'),
  ]);
  return (
    <StatsCard>
      <div className="flex items-start justify-between gap-4 px-5 pb-3.5 pt-5">
        <div className="min-w-0">
          <h2 className="font-serif text-[18px] font-medium leading-tight">
            {t('shortfallsTitle')}
          </h2>
          <p className="mt-1 text-[12.5px] text-[var(--ink-3)]">{t('shortfallsHint')}</p>
        </div>
        <a href={csv} className="shrink-0 text-[14px] text-[var(--gold-2)] max-md:py-2.5">
          {gaps('downloadCsv')}
        </a>
      </div>
      <ul>
        {rules.map((rule) => (
          <li key={rule.ruleId} className="border-t border-[var(--rule-2)]">
            <Link
              href={hrefOf(rule.ruleId)}
              className="flex min-h-12 items-center gap-3 px-5 py-3 text-[14.5px] text-inherit hover:bg-[var(--paper)]"
            >
              <span className="min-w-0 flex-1">{dq(`rules.${rule.ruleId}.label`)}</span>
              <span className="font-mono text-[13px]">{rule.failing}</span>
              <ChevronRight aria-hidden className="size-3.5 text-[var(--ink-4)]" />
            </Link>
          </li>
        ))}
      </ul>
    </StatsCard>
  );
}

/** Beats per bar of the analysed songs, most common first. */
export async function OverviewMetre({ songs }: { songs: RepertoireSong[] }) {
  const t = await getTranslations('RepertoireStats.overview');
  const metres = beatsPerBarOf(songs);
  const analysed = songs.filter((song) => song.measured?.beatsPerBar).length;
  const top = metres[0]?.songs ?? 1;
  return (
    <StatsCard className="p-5">
      <div className="mb-3 flex justify-between gap-3">
        <h2>
          <StatsLabel>{t('metre')}</StatsLabel>
        </h2>
        <StatsLabel className="shrink-0">{t('songs', { count: analysed })}</StatsLabel>
      </div>
      {metres.map((metre) => (
        <div
          key={metre.beats}
          title={t('metreHint', { beats: metre.beats, count: metre.songs })}
          className="grid grid-cols-[84px_minmax(0,1fr)_34px] items-center gap-3 py-1.5"
        >
          <span className="whitespace-nowrap font-mono text-[12.5px]">
            {t('beats', { beats: metre.beats })}
          </span>
          <Progress
            value={Math.max((metre.songs / top) * 100, metre.songs > 0 ? 1 : 0)}
            aria-label={t('metreHint', { beats: metre.beats, count: metre.songs })}
            className={GOLD_BAR}
          />
          <span className="text-right font-mono text-[12.5px] text-[var(--ink-3)]">
            {metre.songs}
          </span>
        </div>
      ))}
    </StatsCard>
  );
}
