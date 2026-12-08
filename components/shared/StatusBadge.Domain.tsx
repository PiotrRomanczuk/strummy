'use client';

import { useTranslations } from 'next-intl';
import { getStatusEntry, type StatusGroup } from '@/lib/utils/status-dictionary';
import { StatusBadge } from './StatusBadge';

interface DomainStatusBadgeProps {
  group: StatusGroup;
  status: string;
  className?: string;
}

/** Badge for a database status: tone from the dictionary, label from `StatusBadge.<group>.<status>`. */
export function DomainStatusBadge({ group, status, className }: DomainStatusBadgeProps) {
  const t = useTranslations('StatusBadge');
  const key = `${group}.${status}`;
  const label = t.has(key) ? t(key) : status;

  return <StatusBadge status={label} entry={getStatusEntry(group, status)} className={className} />;
}
