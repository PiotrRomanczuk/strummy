import { getLocale, getTranslations } from 'next-intl/server';

import { cellDate, heatLevel, isFutureCell } from './quiz-history.helpers';

const HEAT_CLASS = [
  'bg-[var(--rule-2)]',
  'bg-[color-mix(in_oklab,var(--gold)_30%,var(--rule-2))]',
  'bg-[color-mix(in_oklab,var(--gold)_55%,var(--rule-2))]',
  'bg-[color-mix(in_oklab,var(--gold)_80%,var(--rule-2))]',
  'bg-[var(--gold-2)]',
] as const;

const CELL = 'size-3.5 shrink-0 rounded-[3px]';

/** "Aktywność dzienna": 12 weeks x 7 days; each cell has a date + count tooltip and screen-reader label. */
export async function QuizHistoryHeatmap({ weeks, now }: { weeks: number[][]; now: Date }) {
  const t = await getTranslations('Skills');
  const locale = await getLocale();
  const total = weeks.flat().reduce((s, n) => s + n, 0);
  const dateFmt = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long' });
  const numFmt = new Intl.NumberFormat(locale);

  return (
    <section className="rounded-xl border border-border bg-card p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-base font-semibold">{t('historyActivity')}</h2>
          <p className="mt-0.5 text-xs text-[var(--ink-4)]">
            {t('historyActivitySub', { count: numFmt.format(total) })}
          </p>
        </div>
        <div
          aria-hidden="true"
          className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--ink-4)]"
        >
          {t('historyLess')}
          {HEAT_CLASS.map((c) => (
            <span key={c} className={`size-3 rounded-[3px] ${c}`} />
          ))}
          {t('historyMore')}
        </div>
      </div>
      <div className="overflow-x-auto pb-1">
        <div className="flex w-max gap-1">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-1">
              {week.map((n, di) => {
                const date = cellDate(now, weeks.length, wi, di);
                if (isFutureCell(date, now)) return <span key={di} className={CELL} aria-hidden />;
                const tip = t('historyCellTip', { date: dateFmt.format(date), count: n });
                return (
                  <span
                    key={di}
                    role="img"
                    aria-label={tip}
                    title={tip}
                    className={`${CELL} ${HEAT_CLASS[heatLevel(n)]}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
        <div className="mt-3 flex w-[212px] justify-between font-mono text-[11px] text-[var(--ink-4)]">
          <span>{t('historyWeeksAgo')}</span>
          <span>{t('historyToday')}</span>
        </div>
      </div>
    </section>
  );
}
