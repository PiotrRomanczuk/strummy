import { formatBillingDay } from './billing-dates';
import { openPurchases, summariseAccounts } from './family-billing.helpers';
import type { StudentPurchase } from './student-billing.helpers';

const purchase = (overrides: Partial<StudentPurchase>): StudentPurchase => ({
  id: 'p',
  description: 'Karnet 4',
  lessonCount: 4,
  amountCents: 48000,
  status: 'pending',
  paymentMethod: null,
  paymentUrl: null,
  invoiceStatus: 'skipped',
  invoiceNumber: null,
  invoiceError: null,
  dueOn: '2026-11-21',
  paidAt: null,
  createdAt: '2026-11-14T10:00:00Z',
  ...overrides,
});

describe('openPurchases', () => {
  it('keeps unpaid packages, earliest due first, undated last', () => {
    const open = openPurchases([
      purchase({ id: 'late', dueOn: '2027-01-02' }),
      purchase({ id: 'paid', status: 'paid' }),
      purchase({ id: 'undated', dueOn: null }),
      purchase({ id: 'cancelled', status: 'cancelled' }),
      purchase({ id: 'early', dueOn: '2026-12-31' }),
    ]);
    expect(open.map((p) => p.id)).toEqual(['early', 'late', 'undated']);
  });

  it('keeps the incoming order of packages due the same day and of undated ones', () => {
    const open = openPurchases([
      purchase({ id: 'undated-1', dueOn: null }),
      purchase({ id: 'day-1', dueOn: '2026-11-21' }),
      purchase({ id: 'day-2', dueOn: '2026-11-21' }),
      purchase({ id: 'undated-2', dueOn: null }),
      purchase({ id: 'day-3', dueOn: '2026-11-21' }),
    ]);
    expect(open.map((p) => p.id)).toEqual(['day-1', 'day-2', 'day-3', 'undated-1', 'undated-2']);
  });

  it('leaves the list it was given as it was', () => {
    const given = [
      purchase({ id: 'late', dueOn: '2026-12-01' }),
      purchase({ id: 'paid', status: 'paid' }),
      purchase({ id: 'early', dueOn: '2026-11-01' }),
    ];
    openPurchases(given);
    summariseAccounts([{ balance: 0, purchases: given, hasActivity: true }]);
    expect(given.map((p) => p.id)).toEqual(['late', 'paid', 'early']);
  });
});

describe('summariseAccounts', () => {
  it('is null when billing was never used — no card for that student', () => {
    const unused = { balance: 3, purchases: [purchase({})], hasActivity: false };
    expect(summariseAccounts([unused])).toBeNull();
  });

  it('adds up what is due and picks the nearest due date', () => {
    expect(
      summariseAccounts([
        {
          balance: -2,
          hasActivity: true,
          purchases: [
            purchase({ amountCents: 48000, dueOn: '2026-11-28' }),
            purchase({ amountCents: 1999, dueOn: '2026-11-21' }),
            purchase({ amountCents: 0, dueOn: null }),
            purchase({ amountCents: 1, status: 'paid' }),
            purchase({ amountCents: 2, status: 'cancelled' }),
          ],
        },
      ])
    ).toEqual({ balance: -2, openCount: 3, openAmountCents: 49999, nextDueOn: '2026-11-21' });
  });

  it('reports nothing due once everything is paid', () => {
    expect(
      summariseAccounts([
        { balance: 3, hasActivity: true, purchases: [purchase({ status: 'paid' })] },
      ])
    ).toEqual({ balance: 3, openCount: 0, openAmountCents: 0, nextDueOn: null });
  });

  it('has no next due date when every open package is undated', () => {
    const purchases = [purchase({ dueOn: null }), purchase({ dueOn: null })];
    expect(summariseAccounts([{ balance: 0, purchases, hasActivity: true }])).toMatchObject({
      openCount: 2,
      nextDueOn: null,
    });
  });

  it('takes the lowest balance of several teachers, never the sum', () => {
    const account = (balance: number) => ({ balance, purchases: [], hasActivity: true });
    expect(summariseAccounts([account(5), account(-1)])?.balance).toBe(-1);
  });
});

describe('formatBillingDay', () => {
  it('keeps the calendar day whatever the time zone', () => {
    expect(formatBillingDay('2026-11-21', 'pl')).toBe('21.11.2026');
    expect(formatBillingDay('2026-01-01', 'en-US')).toBe('1/1/2026');
  });
});
