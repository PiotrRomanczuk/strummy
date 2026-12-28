import {
  buildIncomeCsv,
  buildStudentRows,
  csvAmount,
  incomeFileName,
  lowestBalances,
  monthIncome,
  paidSales,
  parseMonth,
  shiftMonth,
  studentState,
} from './teacher-finance-views.helpers';
import type { FinanceSale } from './teacher-finance.helpers';

const sale = (values: Partial<FinanceSale>): FinanceSale => ({
  id: 'p',
  studentId: 's1',
  studentName: 'Ola',
  description: 'Karnet',
  amountCents: 10000,
  status: 'paid',
  dueOn: null,
  paidAt: '2026-12-05T10:00:00Z',
  createdAt: '2026-11-01T10:00:00Z',
  paymentMethod: 'transfer',
  ...values,
});

describe('lowestBalances', () => {
  const entry = (student_id: string, teacher_id: string, delta: number) => ({
    student_id,
    teacher_id,
    delta,
  });

  it('never lets lessons paid to one teacher cover a debt with another', () => {
    const balances = lowestBalances([
      entry('s1', 'a', 5),
      entry('s1', 'b', -1),
      entry('s2', 'a', 4),
      entry('s2', 'a', -1),
    ]);
    expect([...balances]).toEqual([
      ['s1', -1],
      ['s2', 3],
    ]);
  });

  it('has nothing to say without entries', () => {
    expect(lowestBalances([]).size).toBe(0);
  });
});

describe('student state and rows', () => {
  it('splits negative, 0–1 and the rest', () => {
    expect(studentState(-1)).toBe('negative');
    expect(studentState(0)).toBe('low');
    expect(studentState(1)).toBe('low');
    expect(studentState(2)).toBe('ok');
  });

  it('orders the neediest first and finds the latest payment', () => {
    const sales = [
      sale({ id: 'a', studentId: 's1', paidAt: '2026-11-01T10:00:00Z', amountCents: 100 }),
      sale({ id: 'b', studentId: 's1', paidAt: '2026-12-01T10:00:00Z', amountCents: 200 }),
      sale({ id: 'c', studentId: 's3', studentName: 'Cezary', status: 'pending', paidAt: null }),
    ];
    const rows = buildStudentRows(sales, [
      { studentId: 's1', studentName: 'Ola', balance: 5 },
      { studentId: 's2', studentName: 'Bartek', balance: -2 },
    ]);
    expect(rows.map((r) => [r.studentId, r.state])).toEqual([
      ['s2', 'negative'],
      ['s3', 'low'],
      ['s1', 'ok'],
    ]);
    expect(rows[2].lastPayment).toEqual({
      paidAt: '2026-12-01T10:00:00Z',
      amountCents: 200,
      method: 'transfer',
    });
    expect(rows[0].lastPayment).toBeNull();
    expect(rows[1].lastPayment).toBeNull();
  });

  it('breaks ties by balance then name, and treats a missing method as null', () => {
    const rows = buildStudentRows(
      [sale({ paymentMethod: undefined })],
      [
        { studentId: 'b', studentName: 'Zed', balance: 0 },
        { studentId: 'a', studentName: 'Abe', balance: 0 },
        { studentId: 's1', studentName: 'Ola', balance: -1 },
      ]
    );
    expect(rows.map((r) => r.studentId)).toEqual(['s1', 'a', 'b']);
    expect(rows[0].lastPayment?.method).toBeNull();
  });
});

describe('income of a month', () => {
  const paid = paidSales([
    sale({ id: 'dec1', paidAt: '2026-12-05T10:00:00Z' }),
    sale({ id: 'dec2', paidAt: '2026-12-20T10:00:00Z', amountCents: 5050 }),
    sale({ id: 'nov', paidAt: '2026-11-30T10:00:00Z' }),
    // 23:30 UTC on 30 Nov is already 1 Dec in Warsaw.
    sale({ id: 'edge', paidAt: '2026-11-30T23:30:00Z' }),
    sale({ id: 'open', status: 'pending', paidAt: null }),
    sale({ id: 'cancelled', status: 'cancelled', paidAt: null }),
  ]);

  it('keeps only paid sales, the latest first', () => {
    expect(paid.map((s) => s.id)).toEqual(['dec2', 'dec1', 'edge', 'nov']);
  });

  it('groups by the Warsaw month and sums', () => {
    const dec = monthIncome(paid, '2026-12');
    expect(dec.rows.map((r) => [r.id, r.day])).toEqual([
      ['dec2', '2026-12-20'],
      ['dec1', '2026-12-05'],
      ['edge', '2026-12-01'],
    ]);
    expect(dec.totalCents).toBe(25050);
    expect(monthIncome(paid, '2026-11').rows.map((r) => r.id)).toEqual(['nov']);
    expect(monthIncome(paid, '2026-10')).toEqual({ rows: [], totalCents: 0 });
  });
});

describe('month parameter', () => {
  it('accepts a real month up to the current one', () => {
    expect(parseMonth('2026-10', '2026-12')).toBe('2026-10');
    expect(parseMonth('2026-12', '2026-12')).toBe('2026-12');
  });
  it('falls back to the current month', () => {
    for (const bad of [undefined, '', '2027-01', '2026-13', '2026-00', 'abc', '2026-1']) {
      expect(parseMonth(bad, '2026-12')).toBe('2026-12');
    }
  });
  it('shifts across the year end', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
  });
});

describe('CSV', () => {
  it('writes zloty amounts with a decimal comma', () => {
    expect(csvAmount(48000)).toBe('480,00');
    expect(csvAmount(5)).toBe('0,05');
    expect(csvAmount(-12345)).toBe('-123,45');
  });

  it('names the file by month', () => {
    expect(incomeFileName('2026-12')).toBe('wplywy-2026-12.csv');
  });

  it('has one line per visible row, quoted and defused where needed', () => {
    const rows = monthIncome(
      [
        sale({ id: 'a', studentName: 'Kowalska; Anna', description: 'Karnet "4"' }),
        sale({ id: 'b', studentName: '=HYPERLINK("x")', paidAt: '2026-12-04T10:00:00Z' }),
      ],
      '2026-12'
    ).rows;
    const csv = buildIncomeCsv(rows, ['Data', 'Uczeń', 'Opis', 'Kwota', 'Forma'], (m) => m ?? '');
    expect(csv.startsWith('﻿Data;Uczeń;Opis;Kwota;Forma\r\n')).toBe(true);
    expect(csv.split('\r\n')).toEqual([
      '﻿Data;Uczeń;Opis;Kwota;Forma',
      '2026-12-05;"Kowalska; Anna";"Karnet ""4""";100,00;transfer',
      `2026-12-04;"'=HYPERLINK(""x"")";Karnet;100,00;transfer`,
      '',
    ]);
  });

  it('is only a header when there are no rows', () => {
    expect(buildIncomeCsv([], ['A', 'B'], () => '')).toBe('﻿A;B\r\n');
  });
});
