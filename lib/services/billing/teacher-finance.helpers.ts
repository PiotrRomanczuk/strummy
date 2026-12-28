/**
 * The numbers of the teacher's Finanse page, from plain rows. No I/O and no
 * clock of its own: `now` is passed in, and every calendar day is a Warsaw day.
 */
import { warsawToday } from './billing-dates';
import {
  buildStudentRows,
  ENDING_BALANCE,
  paidSales,
  type StudentRow,
} from './teacher-finance-views.helpers';

export { ENDING_BALANCE };

export type FinanceSale = {
  id: string;
  studentId: string;
  studentName: string;
  description: string;
  /** What the sale brings in: the price, minus what was given back. */
  amountCents: number;
  status: 'pending' | 'paid' | 'cancelled' | 'refunded';
  /** `YYYY-MM-DD`; null while no deadline was set. */
  dueOn: string | null;
  paidAt: string | null;
  createdAt: string;
  /** `package_purchases.payment_method`: infakt, transfer, cash, other. */
  paymentMethod?: string | null;
};

export type FinanceBalance = { studentId: string; studentName: string; balance: number };

export type DueSale = FinanceSale & {
  /** Whole days past `dueOn`; 0 or less while it is still on time. */
  daysOverdue: number;
  isOverdue: boolean;
};

export type TeacherFinance = {
  /** A query failed: every number is to be read as unreliable. */
  hasLoadError: boolean;
  /** False while nothing was ever sold. */
  hasSales: boolean;
  /** The month the inflow is counted in, as `YYYY-MM` (Warsaw). */
  inflowMonth: string;
  inflowCents: number;
  inflowCount: number;
  previousInflowCents: number;
  openCents: number;
  openCount: number;
  overdueCents: number;
  overdueCount: number;
  oldestOverdueDays: number;
  /** Every unpaid sale, overdue first (oldest deadline first), then by deadline. */
  due: DueSale[];
  /** Students with 0–1 lessons left or in debt, the lowest balance first. */
  ending: FinanceBalance[];
  /** Every student with a balance or a sale (Uczniowie tab). */
  students: StudentRow[];
  /** Every paid sale, the latest payment first (Wpływy tab). */
  paid: FinanceSale[];
};

/** `YYYY-MM` of a `YYYY-MM-DD` day. */
export const monthOf = (isoDay: string): string => isoDay.slice(0, 7);

/** The month before a `YYYY-MM`. */
export function previousMonth(month: string): string {
  const [year, mon] = month.split('-').map(Number);
  return new Date(Date.UTC(year, mon - 2, 1)).toISOString().slice(0, 7);
}

/** Whole days from `fromDay` to `toDay` (both `YYYY-MM-DD`). */
export function daysBetween(fromDay: string, toDay: string): number {
  const ms = Date.parse(`${toDay}T00:00:00Z`) - Date.parse(`${fromDay}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

function sumPaidIn(sales: FinanceSale[], month: string) {
  const paid = paidSales(sales).filter(
    (sale) => monthOf(warsawToday(new Date(sale.paidAt ?? ''))) === month
  );
  return { cents: paid.reduce((sum, sale) => sum + sale.amountCents, 0), count: paid.length };
}

function toDue(sale: FinanceSale, today: string): DueSale {
  const daysOverdue = sale.dueOn ? daysBetween(sale.dueOn, today) : 0;
  return { ...sale, daysOverdue, isOverdue: daysOverdue > 0 };
}

const byDeadline = (a: DueSale, b: DueSale) =>
  Number(b.isOverdue) - Number(a.isOverdue) ||
  (a.dueOn ?? '9999-12-31').localeCompare(b.dueOn ?? '9999-12-31') ||
  a.createdAt.localeCompare(b.createdAt);

const sumCents = (rows: DueSale[]) => rows.reduce((total, row) => total + row.amountCents, 0);

/** Sales and balances in, the page's figures out. */
export function computeTeacherFinance(
  sales: FinanceSale[],
  balances: FinanceBalance[],
  now: Date
): Omit<TeacherFinance, 'hasLoadError'> {
  const today = warsawToday(now);
  const inflowMonth = monthOf(today);
  const inflow = sumPaidIn(sales, inflowMonth);
  const due = sales
    .filter((sale) => sale.status === 'pending')
    .map((sale) => toDue(sale, today))
    .sort(byDeadline);
  const overdue = due.filter((sale) => sale.isOverdue);

  return {
    hasSales: sales.length > 0,
    inflowMonth,
    inflowCents: inflow.cents,
    inflowCount: inflow.count,
    previousInflowCents: sumPaidIn(sales, previousMonth(inflowMonth)).cents,
    openCents: sumCents(due),
    openCount: due.length,
    overdueCents: sumCents(overdue),
    overdueCount: overdue.length,
    oldestOverdueDays: Math.max(0, ...overdue.map((sale) => sale.daysOverdue)),
    due,
    ending: balances
      .filter((row) => row.balance <= ENDING_BALANCE)
      .sort((a, b) => a.balance - b.balance || a.studentName.localeCompare(b.studentName)),
    students: buildStudentRows(sales, balances),
    paid: paidSales(sales),
  };
}
