'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import type { AuditActorRole, AuditEntry } from '@/lib/services/admin-audit-queries';
import { cn } from '@/lib/utils';

import { adminCardClass, adminMonoClass, adminRowClass } from './admin-card.styles';
import { useAgo } from './useAgo';

const DOT: Record<AuditActorRole, string> = {
  admin: 'bg-[var(--gold-2)]',
  teacher: 'bg-[var(--info)]',
  student: 'bg-[var(--ink-4)]',
  parent: 'bg-[var(--ink-4)]',
  other: 'bg-[var(--ink-4)]',
  system: 'bg-[var(--ink-4)]',
};
/** Parents, students and others appear only under "all". */
const FILTERS = ['all', 'admin', 'teacher', 'system'] as const;

/** "Audit log · Recent activity", filterable by who acted; the sentence is built from the event key. */
export function AdminAuditCard({ entries, now }: { entries: AuditEntry[]; now: Date }) {
  const t = useTranslations('AdminDashboard.audit');
  const ago = useAgo(now);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');
  const shown = filter === 'all' ? entries : entries.filter((e) => e.actorRole === filter);
  return (
    <section className={cn(adminCardClass, 'p-0')}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--rule)] px-5 py-3.5">
        <div>
          <div className="text-[14px] font-semibold">{t('title')}</div>
          <div className="text-[12px] text-[var(--ink-4)]">{t('subtitle')}</div>
        </div>
        <div className="flex gap-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                'ui-tap cursor-pointer rounded-full border px-2.5 py-1 text-[11px] max-md:min-h-11',
                filter === f
                  ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]'
                  : 'border-[var(--rule)] bg-transparent text-[var(--ink-3)]'
              )}
            >
              {t(`filter.${f}`)}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 && (
        <div className="px-5 py-4 text-[12px] text-[var(--ink-4)]">{t('empty')}</div>
      )}
      {shown.map((a) => {
        const [entity, action] = a.eventKey.split('.');
        const form =
          action === 'status_changed' || action === 'role_changed' ? 'entityOf' : 'entity';
        return (
          <div key={a.id} className={cn(adminRowClass, 'items-start')}>
            <span className={cn('mt-1.5 size-1.5 shrink-0 rounded-full', DOT[a.actorRole])} />
            <div className="min-w-0 flex-1 text-[12px] leading-[1.45] [overflow-wrap:anywhere]">
              <span className="font-mono text-[var(--ink-3)]">
                {a.actorName ?? t('systemActor')}
              </span>{' '}
              {t.rich(`event.${action}`, {
                entity: t(`${form}.${entity}`),
                target: a.params.target ?? '',
                b: (chunks) => <b className="font-medium">{chunks}</b>,
              })}
            </div>
            <span className={cn(adminMonoClass, 'whitespace-nowrap')}>{ago(a.at)}</span>
          </div>
        );
      })}
    </section>
  );
}
