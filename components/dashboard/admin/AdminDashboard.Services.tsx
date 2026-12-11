'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { IdentifiedServiceCheck, ServiceStatus } from '@/types/health';
import { cn } from '@/lib/utils';

import {
  adminCardClass,
  adminDotClass,
  adminLinkClass,
  adminMonoClass,
  adminRowClass,
  type AdminTone,
} from './admin-card.styles';
import { useAdminHealth } from './AdminHealth';
import { configuredServices, latencyParts } from './admin-health.helpers';

const TONE: Record<ServiceStatus, AdminTone> = {
  healthy: 'ok',
  degraded: 'warn',
  error: 'danger',
  unconfigured: 'muted',
};

/** "Services": the live /api/health checks, named and described from stable keys. */
export function AdminServicesCard() {
  const t = useTranslations('AdminDashboard.services');
  const format = useFormatter();
  const { state, retry } = useAdminHealth();
  const services = state.status === 'ready' ? configuredServices(state.services) : null;
  const [isExpanded, setIsExpanded] = useState(false);
  const ok = services?.filter((s) => s.status === 'healthy').length ?? 0;

  const latency = (s: IdentifiedServiceCheck) => {
    if (s.latencyMs == null) return '—';
    const { value, unit } = latencyParts(s.latencyMs);
    return t(`latency.${unit}`, { value: format.number(value) });
  };
  const note = (s: IdentifiedServiceCheck) =>
    s.status === 'healthy' ? null : t(`messages.${s.messageCode}`, { ...s.messageParams });

  return (
    <section className={cn(adminCardClass, 'p-0')}>
      <div className="flex items-baseline justify-between border-b border-[var(--rule)] px-5 py-3.5">
        <span className="text-[14px] font-semibold">{t('title')}</span>
        {services && (
          <span
            className={cn(
              adminMonoClass,
              ok === services.length ? 'text-[var(--success)]' : 'text-[var(--warn)]'
            )}
          >
            {t('okCount', { ok, total: services.length })}
          </span>
        )}
      </div>
      {state.status === 'loading' && <Skeleton className="m-5 h-20" />}
      {state.status === 'failed' && (
        <div
          role="alert"
          className="m-4 flex items-center justify-between gap-3 rounded-lg border border-[var(--danger)] p-3 text-[12px] text-[var(--danger)]"
        >
          {t('failed')}
          <Button type="button" variant="secondary" size="sm" onClick={retry}>
            {t('retry')}
          </Button>
        </div>
      )}
      {services?.length === 0 && (
        <div className="px-5 py-4 text-[12px] text-[var(--ink-4)]">{t('none')}</div>
      )}
      <div>
        {services?.map((s) => (
          <div
            key={s.id}
            className={cn(adminRowClass, s.status === 'healthy' && !isExpanded && 'max-md:hidden')}
          >
            <span className={cn('size-2 shrink-0 rounded-full', adminDotClass[TONE[s.status]])} />
            <div className="min-w-0 flex-1 text-[13px]">
              {t(`names.${s.id}`)}
              {note(s) && <div className="truncate text-[11px] text-[var(--ink-4)]">{note(s)}</div>}
            </div>
            <span className={adminMonoClass}>{latency(s)}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between px-5 py-1 md:py-2.5">
        {services && !isExpanded && ok > 0 && (
          <Button
            type="button"
            variant="link"
            onClick={() => setIsExpanded(true)}
            className={cn(adminLinkClass, 'h-auto min-h-11 p-0 md:hidden')}
          >
            {t('showAll', { count: services.length })}
          </Button>
        )}
        <Link
          href="/dashboard/logs"
          className={cn(adminLinkClass, 'max-md:min-h-11 max-md:inline-flex max-md:items-center')}
        >
          {t('logs')}
        </Link>
      </div>
    </section>
  );
}
