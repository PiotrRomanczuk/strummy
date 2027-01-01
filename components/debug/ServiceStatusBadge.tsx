import { CheckCircle, AlertTriangle, XCircle, MinusCircle, type LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import type { ServiceStatus } from '@/types/health';
import { STATUS_BADGE_CLASS } from './service-status.helpers';

const ICON: Record<ServiceStatus, LucideIcon> = {
  healthy: CheckCircle,
  degraded: AlertTriangle,
  error: XCircle,
  unconfigured: MinusCircle,
};

interface StatusBadgeProps {
  status: ServiceStatus;
  /** Replaces the status label (used for the summary badge). */
  label?: string;
  className?: string;
}

export function ServiceStatusBadge({ status, label, className }: StatusBadgeProps) {
  const t = useTranslations('AdminDebug.status');
  const Icon = ICON[status];
  return (
    <span
      data-status={status}
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium',
        STATUS_BADGE_CLASS[status],
        className
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {label ?? t(status)}
    </span>
  );
}
