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

export type FinanceTab = 'summary' | 'due' | 'students' | 'income';
export type DueFilter = 'all' | 'overdue';
export type StudentFilter = 'all' | 'negative' | 'low';

const TABS: FinanceTab[] = ['due', 'students', 'income'];

export const parseTab = (value: string | undefined): FinanceTab =>
  TABS.find((tab) => tab === value) ?? 'summary';

export const parseFilter = (value: string | undefined): DueFilter =>
  value === 'overdue' ? 'overdue' : 'all';

export const parseStudentFilter = (value: string | undefined): StudentFilter =>
  value === 'negative' || value === 'low' ? value : 'all';

/** `filter` is the due filter on Należności and the student filter on Uczniowie. */
export function tabHref(
  tab: FinanceTab,
  filter?: DueFilter | StudentFilter,
  month?: string
): string {
  if (tab === 'summary') return '/dashboard/billing';
  const query = new URLSearchParams({ tab });
  if (filter && filter !== 'all') query.set('filter', filter);
  if (month) query.set('month', month);
  return `/dashboard/billing?${query}`;
}

export const studentHref = (studentId: string): string => `/dashboard/users/${studentId}`;
