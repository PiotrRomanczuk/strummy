'use client';

import { useLocale, useTranslations } from 'next-intl';

import { useAdminHealth } from './AdminHealth';
import { summarizeHealth, type HealthHeadline } from './admin-health.helpers';
import type { AdminTone } from './admin-card.styles';

const TONE: Record<HealthHeadline['kind'], AdminTone> = {
  ok: 'ok',
  attention: 'warn',
  outage: 'danger',
  loading: 'muted',
  unknown: 'muted',
};

/** The page verdict as words plus its tone, translated from the shared health state. */
export const useHealthHeadline = () => {
  const t = useTranslations('AdminDashboard');
  const locale = useLocale();
  const summary = summarizeHealth(useAdminHealth().state);
  const names =
    summary.kind === 'outage'
      ? summary.ids.map((id) => t(`services.names.${id}`).toLocaleLowerCase(locale)).join(', ')
      : '';
  const headline = t(`headline.${summary.kind}`, {
    count: summary.kind === 'attention' ? summary.count : 0,
    names,
  });
  return { headline, tone: TONE[summary.kind], summary };
};
