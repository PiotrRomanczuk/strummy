import { useTranslations } from 'next-intl';
import { STATUS_ORDER } from './service-status.helpers';
import type { ServiceStatus } from '@/types/health';

/**
 * "1 błąd · 1 spowolniona" text. Desktop lists only problems (`includeHealthy`
 * false), the phone summary adds the healthy count as the design shows.
 */
export function useServiceSummary(
  counts: Record<ServiceStatus, number>,
  includeHealthy: boolean
): string {
  const t = useTranslations('AdminDebug.summary');
  const parts = STATUS_ORDER.filter(
    (status) => counts[status] > 0 && (includeHealthy || status !== 'healthy')
  ).map((status) => t(status, { count: counts[status] }));
  return parts.length > 0 ? parts.join(' · ') : t('allHealthy');
}
