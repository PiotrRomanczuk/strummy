import { formatBillingDay, warsawToday } from '@/lib/services/billing/billing-dates';

/** "grudzień" / "December" for a `YYYY-MM`. */
export function monthLabel(month: string, locale: string): string {
  return new Date(`${month}-15T12:00:00Z`).toLocaleDateString(locale, {
    month: 'long',
    timeZone: 'UTC',
  });
}

/** The Warsaw day a timestamp falls on, as the viewer reads it. */
export function warsawDay(timestamp: string, locale: string): string {
  return formatBillingDay(warsawToday(new Date(timestamp)), locale);
}

export type FinanceTab = 'summary' | 'due';
export type DueFilter = 'all' | 'overdue';

export const parseTab = (value: string | undefined): FinanceTab =>
  value === 'due' ? 'due' : 'summary';

export const parseFilter = (value: string | undefined): DueFilter =>
  value === 'overdue' ? 'overdue' : 'all';

export function tabHref(tab: FinanceTab, filter?: DueFilter): string {
  if (tab === 'summary') return '/dashboard/billing';
  return filter === 'overdue'
    ? '/dashboard/billing?tab=due&filter=overdue'
    : '/dashboard/billing?tab=due';
}

export const studentHref = (studentId: string): string => `/dashboard/users/${studentId}`;
