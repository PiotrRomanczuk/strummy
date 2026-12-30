import { isModuleEnabled } from '@/lib/config/modules';

/**
 * Who runs billing: price list, sales, rates, counting a missed lesson. Only the
 * admin (owner decision 2026-12-29); other teachers do not see it. A student and a
 * parent reading their own balance do not go through this check.
 */
export const canManageBilling = ({ isAdmin }: { isAdmin: boolean }): boolean =>
  isAdmin && isModuleEnabled('billing');

export const COUNTED_ABSENCE_ADMIN_ONLY = 'Only an admin can count a missed lesson';

/** The trigger `guard_absence_billable` refused: a counted absence is set and taken back by the admin. */
export const isCountedAbsenceRefusal = (error: { message: string } | null): boolean =>
  error?.message === 'billing: only an admin can count a missed lesson';
