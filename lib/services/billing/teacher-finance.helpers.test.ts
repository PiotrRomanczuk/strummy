import {
  computeTeacherFinance,
  daysBetween,
  monthOf,
  previousMonth,
  type FinanceSale,
} from './teacher-finance.helpers';

const NOW = new Date('2026-12-09T10:00:00Z');

const sale = (values: Partial<FinanceSale>): FinanceSale => ({
  id: 'p',
  studentId: 's1',
  studentName: 'Ola',
  description: 'Karnet',
  amountCents: 10000,
  status: 'pending',
  dueOn: null,
  paidAt: null,
  createdAt: '2026-11-01T10:00:00Z',
  ...values,
});

describe('month and day arithmetic', () => {
  it('finds the month before, across the year end', () => {
    expect(previousMonth('2026-12')).toBe('2026-11');
    expect(previousMonth('2027-01')).toBe('2026-12');
    expect(monthOf('2026-12-09')).toBe('2026-12');
  });

  it('counts whole days between two days', () => {
    expect(daysBetween('2026-11-27', '2026-12-09')).toBe(12);
    expect(daysBetween('2026-12-09', '2026-12-09')).toBe(0);
    expect(daysBetween('2026-12-10', '2026-12-09')).toBe(-1);
  });
});

describe('computeTeacherFinance', () => {
  it('counts a payment in the Warsaw month, not the UTC one', () => {
    const sales = [
      // 23:30 UTC on 30 Nov is already 1 Dec in Warsaw.
      sale({ id: 'a', status: 'paid', amountCents: 5000, paidAt: '2026-11-30T23:30:00Z' }),
      // 22:30 UTC on 30 Nov is still 30 Nov in Warsaw.
      sale({ id: 'b', status: 'paid', amountCents: 7000, paidAt: '2026-11-30T22:30:00Z' }),
      sale({ id: 'c', status: 'paid', amountCents: 3000, paidAt: '2026-12-08T09:00:00Z' }),
    ];
    const finance = computeTeacherFinance(sales, [], NOW);
    expect(finance.inflowMonth).toBe('2026-12');
    expect(finance.inflowCents).toBe(8000);
    expect(finance.inflowCount).toBe(2);
    expect(finance.previousInflowCents).toBe(7000);
  });

  it('counts what was kept of a refunded sale, and nothing of one given back in full', () => {
    const paidAt = '2026-12-02T10:00:00Z';
    const finance = computeTeacherFinance(
      [
        sale({ id: 'part', status: 'refunded', amountCents: 2500, paidAt }),
        sale({ id: 'full', status: 'refunded', amountCents: 0, paidAt }),
      ],
      [],
      NOW
    );
    expect(finance.inflowCents).toBe(2500);
    expect(finance.inflowCount).toBe(1);
    expect(finance.paid.map((row) => row.id)).toEqual(['part']);
    expect(finance.openCents).toBe(0);
  });

  it('ignores cancelled sales in every total but still knows something was sold', () => {
    const finance = computeTeacherFinance(
      [sale({ status: 'cancelled', paidAt: '2026-12-01T10:00:00Z' })],
      [],
      NOW
    );
    expect(finance.hasSales).toBe(true);
    expect(finance.openCount).toBe(0);
    expect(finance.inflowCount).toBe(0);
  });

  it('reports no sales for an empty list', () => {
    expect(computeTeacherFinance([], [], NOW).hasSales).toBe(false);
  });

  it('splits what is owed into on time and overdue, overdue first and oldest first', () => {
    const sales = [
      sale({ id: 'later', dueOn: '2026-12-20', amountCents: 1000 }),
      sale({ id: 'today', dueOn: '2026-12-09', amountCents: 2000 }),
      sale({ id: 'new', dueOn: '2026-12-07', amountCents: 4000 }),
      sale({ id: 'old', dueOn: '2026-11-27', amountCents: 8000 }),
      sale({ id: 'open', dueOn: null, amountCents: 16000 }),
    ];
    const finance = computeTeacherFinance(sales, [], NOW);
    expect(finance.due.map((row) => row.id)).toEqual(['old', 'new', 'today', 'later', 'open']);
    expect(finance.openCents).toBe(31000);
    expect(finance.openCount).toBe(5);
    expect(finance.overdueCents).toBe(12000);
    expect(finance.overdueCount).toBe(2);
    expect(finance.oldestOverdueDays).toBe(12);
    expect(finance.due[0]).toMatchObject({ isOverdue: true, daysOverdue: 12 });
    expect(finance.due[2]).toMatchObject({ isOverdue: false, daysOverdue: 0 });
  });

  it('has no oldest overdue day when nothing is overdue', () => {
    const finance = computeTeacherFinance([sale({ dueOn: '2026-12-31' })], [], NOW);
    expect(finance.overdueCount).toBe(0);
    expect(finance.oldestOverdueDays).toBe(0);
  });

  it('lists students with a balance of 1 or less, the lowest first, debt included', () => {
    const balances = [
      { studentId: 'a', studentName: 'Zofia', balance: 1 },
      { studentId: 'b', studentName: 'Adam', balance: 5 },
      { studentId: 'c', studentName: 'Karol', balance: -2 },
      { studentId: 'd', studentName: 'Anna', balance: 0 },
      { studentId: 'e', studentName: 'Ala', balance: 1 },
    ];
    const finance = computeTeacherFinance([], balances, NOW);
    expect(finance.ending.map((row) => row.studentId)).toEqual(['c', 'd', 'e', 'a']);
  });
});
