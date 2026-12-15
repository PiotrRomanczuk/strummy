import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { StudentInitials } from '@/components/lessons/LessonPrimitives';
import type { AdminAtRiskStudent } from '@/lib/services/admin-platform-queries';
import { cn } from '@/lib/utils';

import {
  adminCardClass,
  adminEyebrowClass,
  adminLinkClass,
  adminMonoClass,
  adminRowClass,
} from './admin-card.styles';

/** Over 21 quiet days is red, over 14 gold, otherwise muted. */
const toneClass = (days: number) =>
  days > 21 ? 'text-[var(--danger)]' : days > 14 ? 'text-[var(--warn)]' : 'text-[var(--ink-4)]';
const barClass = (days: number) =>
  days > 21 ? 'bg-[var(--danger)]' : days > 14 ? 'bg-[var(--warn)]' : 'bg-[var(--ink-4)]';

/** "Trending churn": students whose practice went quiet 8–90 days ago, longest first. */
export const AdminAtRiskCard = ({
  students,
  total,
}: {
  students: AdminAtRiskStudent[];
  total: number;
}) => {
  const t = useTranslations('AdminDashboard.atRisk');
  return (
    <section className={cn(adminCardClass, 'p-0')}>
      <div className="flex items-baseline justify-between gap-3 border-b border-[var(--rule)] px-5 py-3.5">
        <div>
          <div className="text-[14px] font-semibold">{t('title')}</div>
          <div className={adminEyebrowClass}>{t('count', { count: total })}</div>
        </div>
        <Link href="/dashboard/users" className={adminLinkClass}>
          {t('openStudents')}
        </Link>
      </div>
      {students.length === 0 && (
        <div className="px-5 py-4 text-[13px] text-[var(--ink-4)]">{t('empty')}</div>
      )}
      {students.map((s) => {
        const days = s.daysQuiet ?? 0;
        return (
          <div key={s.id} className={adminRowClass}>
            <StudentInitials name={s.name} email={s.email} color={s.color} size={26} />
            <Link
              href={`/dashboard/users/${s.id}`}
              className="min-w-0 flex-1 text-inherit no-underline"
            >
              <div className="truncate text-[13px] font-medium">{s.name ?? s.email}</div>
              <div className="text-[11px] text-[var(--ink-3)]">
                {s.teacher && t('teacher', { name: s.teacher })} {t('noPractice', { days })}
              </div>
            </Link>
            <div className="hidden w-[120px] shrink-0 sm:block">
              <div className="h-[3px] overflow-hidden rounded-[3px] bg-[var(--rule-2)]">
                <div
                  className={cn('h-full', barClass(days))}
                  style={{ width: `${Math.min(100, (days / 30) * 100)}%` }}
                />
              </div>
            </div>
            <span className={cn(adminMonoClass, 'w-14 text-right', toneClass(days))}>
              {t('days', { days })}
            </span>
            {s.email && (
              <a
                href={`mailto:${s.email}`}
                className="hidden rounded-md border border-[var(--rule)] px-2.5 py-1 text-[11px] text-[var(--ink-2)] no-underline hover:bg-[var(--rule-2)] md:inline-block"
              >
                {t('draftEmail')}
              </a>
            )}
          </div>
        );
      })}
    </section>
  );
};
