'use client';

import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ServiceStatusBadge } from './ServiceStatusBadge';
import { STATUS_FRAME_CLASS, formatClock, formatLatency } from './service-status.helpers';
import type { ServiceCheck } from '@/types/health';

interface ServiceCardProps {
  check: ServiceCheck;
}

export function ServiceCard({ check }: ServiceCardProps) {
  const t = useTranslations('AdminDebug.services');
  const locale = useLocale();
  const [expanded, setExpanded] = useState(false);
  const hasDetails = !!check.details && Object.keys(check.details).length > 0;
  const isMuted = check.status === 'unconfigured';
  const Chevron = expanded ? ChevronDown : ChevronRight;

  return (
    <div
      data-testid="service-card"
      data-status={check.status}
      className={cn(
        'min-w-0 space-y-1.5 rounded-xl border bg-card p-3.5',
        STATUS_FRAME_CLASS[check.status]
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className={cn('text-sm font-semibold', isMuted && 'text-[var(--ink-3)]')}>
          {check.name}
        </h3>
        <ServiceStatusBadge status={check.status} />
      </div>
      <p
        className={cn(
          'font-[family-name:var(--mono)] text-xs',
          check.status === 'error' && 'text-[var(--danger)]',
          check.status === 'degraded' && 'text-[var(--gold-2)]',
          (check.status === 'healthy' || isMuted) && 'text-[var(--ink-3)]'
        )}
      >
        {check.latencyMs !== undefined ? formatLatency(check.latencyMs, locale) : '—'}
        {' · '}
        {formatClock(check.checkedAt, locale)}
      </p>
      {check.message && <p className="text-xs text-[var(--ink-3)]">{check.message}</p>}
      {hasDetails && (
        <Button
          type="button"
          variant="link"
          size="sm"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
          className="h-auto gap-1 p-0 text-xs"
        >
          <Chevron className="size-3" aria-hidden="true" />
          {t('details')}
        </Button>
      )}
      {expanded && hasDetails && (
        <pre className="max-h-32 overflow-auto rounded-md bg-muted p-2 font-[family-name:var(--mono)] text-xs">
          {JSON.stringify(check.details, null, 2)}
        </pre>
      )}
    </div>
  );
}
