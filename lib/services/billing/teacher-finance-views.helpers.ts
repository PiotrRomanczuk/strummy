/**
 * The Uczniowie and Wpływy tabs of the teacher's Finanse page, from plain
 * rows: no I/O, every calendar day a Warsaw day.
 */
import { warsawToday } from './billing-dates';
import type { FinanceBalance, FinanceSale } from './teacher-finance.helpers';

/** Balance at which "lessons are running out" starts. */
export const ENDING_BALANCE = 1;

export type StudentState = 'negative' | 'low' | 'ok';

export const studentState = (balance: number): StudentState =>
  balance < 0 ? 'negative' : balance <= ENDING_BALANCE ? 'low' : 'ok';

export type StudentRow = {
  studentId: string;
  studentName: string;
  balance: number;
  state: StudentState;
  lastPayment: { paidAt: string; amountCents: number; method: string | null } | null;
};

export type LedgerEntry = { student_id: string; teacher_id: string; delta: number };

/**
 * Each student's balance from ledger entries. An admin reads the entries of
 * every teacher: lessons paid to one do not cover another's, so a student of
 * several gets the lowest balance, never the sum (as on the home card).
 */
export function lowestBalances(entries: LedgerEntry[]): Map<string, number> {
  const perTeacher = new Map<string, Map<string, number>>();
  for (const { student_id, teacher_id, delta } of entries) {
    const sums = perTeacher.get(student_id) ?? new Map<string, number>();
    perTeacher.set(student_id, sums.set(teacher_id, (sums.get(teacher_id) ?? 0) + delta));
  }
  return new Map([...perTeacher].map(([id, sums]) => [id, Math.min(...sums.values())]));
}

/**
 * Sales that brought money in, the latest payment first. A refunded one counts
 * with what was kept; given back in full, it is not income.
 */
export const paidSales = (sales: FinanceSale[]): FinanceSale[] =>
  sales
    .filter(
      (sale) =>
        sale.paidAt &&
        (sale.status === 'paid' || (sale.status === 'refunded' && sale.amountCents > 0))
    )
    .sort((a, b) => (b.paidAt ?? '').localeCompare(a.paidAt ?? ''));

const STATE_ORDER: Record<StudentState, number> = { negative: 0, low: 1, ok: 2 };

/** Every student with a balance or a sale: the neediest first, then by name. */
export function buildStudentRows(sales: FinanceSale[], balances: FinanceBalance[]): StudentRow[] {
  const rows = new Map<string, StudentRow>();
  const add = (studentId: string, studentName: string, balance: number) =>
    rows.set(studentId, {
      studentId,
      studentName,
      balance,
      state: studentState(balance),
      lastPayment: null,
    });
  for (const row of balances) add(row.studentId, row.studentName, row.balance);
  for (const sale of sales) {
    if (!rows.has(sale.studentId)) add(sale.studentId, sale.studentName, 0);
  }
  for (const sale of paidSales(sales)) {
    const row = rows.get(sale.studentId);
    if (row && !row.lastPayment) {
      row.lastPayment = {
        paidAt: sale.paidAt ?? '',
        amountCents: sale.amountCents,
        method: sale.paymentMethod ?? null,
      };
    }
  }
  return [...rows.values()].sort(
    (a, b) =>
      STATE_ORDER[a.state] - STATE_ORDER[b.state] ||
      a.balance - b.balance ||
      a.studentName.localeCompare(b.studentName)
  );
}

export type IncomeRow = {
  id: string;
  /** Warsaw day of the payment, `YYYY-MM-DD`. */
  day: string;
  studentId: string;
  studentName: string;
  description: string;
  amountCents: number;
  method: string | null;
};

/** The sales paid in a `YYYY-MM` (Warsaw), the latest first, with their sum. */
export function monthIncome(paid: FinanceSale[], month: string) {
  const rows: IncomeRow[] = paid
    .map((sale) => ({
      id: sale.id,
      day: warsawToday(new Date(sale.paidAt ?? '')),
      studentId: sale.studentId,
      studentName: sale.studentName,
      description: sale.description,
      amountCents: sale.amountCents,
      method: sale.paymentMethod ?? null,
    }))
    .filter((row) => row.day.startsWith(month));
  return { rows, totalCents: rows.reduce((sum, row) => sum + row.amountCents, 0) };
}

/** A `?month=` value if it is a real month not after `current`, else `current`. */
export function parseMonth(value: string | undefined, current: string): string {
  return value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) && value <= current ? value : current;
}

/** The month `delta` months from a `YYYY-MM`. */
export function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number);
  return new Date(Date.UTC(year, mon - 1 + delta, 1)).toISOString().slice(0, 7);
}

export const incomeFileName = (month: string): string => `wplywy-${month}.csv`;

/** `48000` → `480,00`. */
export function csvAmount(cents: number): string {
  const abs = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`;
}

/** Quotes a cell; a leading `= + - @` is defused so a spreadsheet does not run it. */
function csvCell(text: string): string {
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/**
 * Semicolon-separated (Polish spreadsheets read a decimal comma), UTF-8 with a
 * byte-order mark so the diacritics open correctly.
 */
export function buildIncomeCsv(
  rows: IncomeRow[],
  header: string[],
  methodLabel: (method: string | null) => string
): string {
  const lines = [
    header,
    ...rows.map((row) => [
      row.day,
      row.studentName,
      row.description,
      csvAmount(row.amountCents),
      methodLabel(row.method),
    ]),
  ];
  return `﻿${lines.map((line) => line.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
