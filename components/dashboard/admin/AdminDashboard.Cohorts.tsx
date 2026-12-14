import { useTranslations } from 'next-intl';

import type { AdminCohort } from '@/lib/services/admin-platform-queries';
import { cn } from '@/lib/utils';

import { adminCardClass, adminMonoClass } from './admin-card.styles';

const SEGMENTS = [
  { key: 'healthy', color: 'bg-[var(--success)]', dot: 'bg-[var(--success)]' },
  { key: 'atRisk', color: 'bg-[var(--warn)]', dot: 'bg-[var(--warn)]' },
  { key: 'dormant', color: 'bg-[var(--ink-4)]', dot: 'bg-[var(--ink-4)]' },
] as const;

/** "Cohort health": students by tenure, split by how recently they practised. */
export const AdminCohortsCard = ({ cohorts, total }: { cohorts: AdminCohort[]; total: number }) => {
  const t = useTranslations('AdminDashboard.cohorts');
  return (
    <section className={cn(adminCardClass, 'p-5')}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <div className="text-[14px] font-semibold">{t('title')}</div>
          <div className="text-[12px] text-[var(--ink-4)]">{t('subtitle', { count: total })}</div>
        </div>
        <div className="flex gap-3 text-[11px] text-[var(--ink-3)]">
          {SEGMENTS.map((s) => (
            <span key={s.key} className="inline-flex items-center gap-1.5">
              <span className={cn('size-1.5 rounded-full', s.dot)} />
              {t(`segment.${s.key}`)}
            </span>
          ))}
        </div>
      </div>
      {total === 0 && <div className="mt-3 text-[12px] text-[var(--ink-4)]">{t('empty')}</div>}
      <div className="mt-3 flex flex-col gap-2.5">
        {cohorts.map((c) => (
          <div key={c.key} className="flex items-center gap-3">
            <span className="w-[120px] shrink-0 text-[13px] sm:w-[170px]">
              {t(`label.${c.key}`)}
            </span>
            <div
              role="img"
              aria-label={SEGMENTS.map((s) => `${t(`segment.${s.key}`)}: ${c[s.key]}`).join(', ')}
              className="flex h-2.5 grow overflow-hidden rounded-[5px] bg-[var(--rule-2)]"
            >
              {SEGMENTS.map((s) => (
                <i
                  key={s.key}
                  className={cn('block h-full', s.color)}
                  style={{ width: `${c.count ? (c[s.key] / c.count) * 100 : 0}%` }}
                />
              ))}
            </div>
            <span className={cn(adminMonoClass, 'w-6 text-right')}>{c.count}</span>
          </div>
        ))}
      </div>
    </section>
  );
};
