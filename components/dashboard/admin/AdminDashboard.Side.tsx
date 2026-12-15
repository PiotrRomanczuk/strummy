'use client';

import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';

import type { AdminPendingInvite } from '@/lib/services/admin-dashboard-queries';
import { cn } from '@/lib/utils';

import { adminCardClass, adminMonoClass, adminRowClass } from './admin-card.styles';

const DAY = 86_400_000;

/** "Pending invites": invited addresses that have not signed in yet. */
export const AdminPendingCard = ({
  invites,
  now,
}: {
  invites: AdminPendingInvite[];
  now: Date;
}) => {
  const t = useTranslations('AdminDashboard.invites');
  const format = useFormatter();
  const when = (iso: string) => {
    const days = Math.floor((now.getTime() - Date.parse(iso)) / DAY);
    if (days < 1) return t('today');
    if (days < 14) return format.relativeTime(new Date(iso), { now, unit: 'day' });
    return format.dateTime(new Date(iso), {
      day: 'numeric',
      month: 'short',
      timeZone: 'Europe/Warsaw',
    });
  };
  return (
    <section className={cn(adminCardClass, 'p-0')}>
      <div className="flex items-baseline justify-between border-b border-[var(--rule)] px-5 py-3.5">
        <span className="text-[14px] font-semibold">{t('title')}</span>
        <span className={adminMonoClass}>{t('open', { count: invites.length })}</span>
      </div>
      {invites.length === 0 && (
        <div className="px-5 py-4 text-[12px] text-[var(--ink-4)]">{t('empty')}</div>
      )}
      {invites.map((p) => (
        <div key={p.id} className={adminRowClass}>
          <div className="min-w-0 flex-1">
            <div className="truncate font-mono text-[12px] text-[var(--ink-2)]">{p.email}</div>
            <div className="text-[11px] text-[var(--ink-4)]">
              {t('invited', { when: when(p.createdAt) })}
            </div>
          </div>
          <Link
            href={`/dashboard/users/${p.id}`}
            className="ui-tap max-md:inline-flex max-md:min-h-11 max-md:items-center rounded-md border border-[var(--rule)] px-2.5 py-1 text-[11px] text-[var(--ink-3)] no-underline hover:bg-[var(--rule-2)]"
          >
            {t('openInvite')}
          </Link>
        </div>
      ))}
    </section>
  );
};

/** Dark "Strummy AI" strip pointing the admin at the assistant with a ready question. */
export const AdminAssistantStrip = ({ topName }: { topName: string | null }) => {
  const t = useTranslations('AdminDashboard.assistant');
  return (
    <section className="rounded-[14px] bg-[var(--ink)] p-5 text-[var(--paper)]">
      <div className="font-mono text-[11px] uppercase tracking-[.16em] opacity-60">
        {t('title')}
      </div>
      <div className="mt-1 text-[13px] leading-[1.4]">
        {topName ? t('prompt', { name: topName }) : t('promptEmpty')}
      </div>
      <Link
        href="/dashboard/ai"
        className="ui-tap mt-3 inline-flex max-md:min-h-11 max-md:items-center rounded-lg bg-[var(--gold-2)] px-3.5 py-2 text-[12px] font-medium text-[var(--on-accent)] no-underline"
      >
        {topName ? t('draftPlan') : t('ask')}
      </Link>
    </section>
  );
};
