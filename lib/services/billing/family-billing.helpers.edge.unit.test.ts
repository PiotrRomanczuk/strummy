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
  dueOn: '2026-11-21',
  paidAt: null,
  createdAt: '2026-11-14T10:00:00Z',
  ...overrides,
});

describe('openPurchases — edge cases', () => {
  it('returns an empty list for an empty input', () => {
    expect(openPurchases([])).toEqual([]);
  });

  it('returns an empty list when nothing is pending', () => {
    const none = openPurchases([
      purchase({ id: 'a', status: 'paid' }),
      purchase({ id: 'b', status: 'cancelled' }),
    ]);
    expect(none).toEqual([]);
  });

  it('keeps a single pending package as it is', () => {
    expect(openPurchases([purchase({ id: 'only' })]).map((p) => p.id)).toEqual(['only']);
  });

  it('keeps the input order for packages with the same due date (stable ties)', () => {
    const open = openPurchases([
      purchase({ id: 'first', dueOn: '2026-11-21' }),
      purchase({ id: 'second', dueOn: '2026-11-21' }),
      purchase({ id: 'third', dueOn: '2026-11-21' }),
    ]);
    expect(open.map((p) => p.id)).toEqual(['first', 'second', 'third']);
  });

  it('keeps the input order among several undated packages', () => {
    const open = openPurchases([
      purchase({ id: 'u1', dueOn: null }),
      purchase({ id: 'dated', dueOn: '2026-11-21' }),
      purchase({ id: 'u2', dueOn: null }),
    ]);
    expect(open.map((p) => p.id)).toEqual(['dated', 'u1', 'u2']);
  });

  it.each([
    ['year end', ['2027-01-01', '2026-12-31'], ['2026-12-31', '2027-01-01']],
    [
      'leap day',
      ['2028-03-01', '2028-02-29', '2028-02-28'],
      ['2028-02-28', '2028-02-29', '2028-03-01'],
    ],
    ['DST switch days', ['2026-10-25', '2026-03-29'], ['2026-03-29', '2026-10-25']],
  ])('sorts due dates across %s', (_label, input, expected) => {
    const open = openPurchases(input.map((dueOn, i) => purchase({ id: `p${i}`, dueOn })));
    expect(open.map((p) => p.dueOn)).toEqual(expected);
  });

  it('gives the same order whatever order the packages arrive in', () => {
    const items = [
      purchase({ id: 'a', dueOn: '2026-12-01' }),
      purchase({ id: 'b', dueOn: '2026-11-01' }),
      purchase({ id: 'c', dueOn: null }),
    ];
    const forward = openPurchases(items).map((p) => p.id);
    const backward = openPurchases([...items].reverse()).map((p) => p.id);
    expect(forward).toEqual(['b', 'a', 'c']);
    expect(backward).toEqual(forward);
  });

  it('does not mutate the array it was given', () => {
    const items = [
      purchase({ id: 'late', dueOn: '2026-12-01' }),
      purchase({ id: 'paid', status: 'paid' }),
      purchase({ id: 'early', dueOn: '2026-11-01' }),
    ];
    const snapshot = items.map((p) => p.id);
    openPurchases(items);
    expect(items.map((p) => p.id)).toEqual(snapshot);
  });
});

describe('summariseAccounts — edge cases', () => {
  it('returns null for an account with no activity, even if purchases are present', () => {
    expect(
      summariseAccounts([{ balance: 3, purchases: [purchase({})], hasActivity: false }])
    ).toBeNull();
  });

  it('summarises an active account with no purchases as zero open packages', () => {
    expect(summariseAccounts([{ balance: 0, purchases: [], hasActivity: true }])).toEqual({
      balance: 0,
      openCount: 0,
      openAmountCents: 0,
      nextDueOn: null,
    });
  });

  it('keeps a negative balance (lessons held but not paid for)', () => {
    expect(summariseAccounts([{ balance: -2, purchases: [], hasActivity: true }])?.balance).toBe(
      -2
    );
  });

  it('counts only pending packages in the open total', () => {
    const summary = summariseAccounts([
      {
        balance: 1,
        hasActivity: true,
        purchases: [
          purchase({ id: 'a', amountCents: 10000 }),
          purchase({ id: 'b', amountCents: 25000 }),
          purchase({ id: 'c', amountCents: 99999, status: 'paid' }),
          purchase({ id: 'd', amountCents: 88888, status: 'cancelled' }),
        ],
      },
    ]);
    expect(summary?.openCount).toBe(2);
    expect(summary?.openAmountCents).toBe(35000);
  });

  it('handles a zero-amount package', () => {
    const summary = summariseAccounts([
      {
        balance: 0,
        hasActivity: true,
        purchases: [purchase({ amountCents: 0 })],
      },
    ]);
    expect(summary).toMatchObject({ openCount: 1, openAmountCents: 0 });
  });

  it('adds many packages exactly, in whole cents', () => {
    const purchases = Array.from({ length: 500 }, (_, i) =>
      purchase({ id: `p${i}`, amountCents: 1999 })
    );
    expect(summariseAccounts([{ balance: 0, purchases, hasActivity: true }])?.openAmountCents).toBe(
      500 * 1999
    );
  });

  it('reports the earliest due date, not the first one in the input', () => {
    const summary = summariseAccounts([
      {
        balance: 0,
        hasActivity: true,
        purchases: [
          purchase({ dueOn: '2027-01-02' }),
          purchase({ dueOn: '2026-12-31' }),
          purchase({ dueOn: null }),
        ],
      },
    ]);
    expect(summary?.nextDueOn).toBe('2026-12-31');
  });

  it('has no next due date when every open package is undated', () => {
    const summary = summariseAccounts([
      {
        balance: 0,
        hasActivity: true,
        purchases: [purchase({ dueOn: null }), purchase({ dueOn: null })],
      },
    ]);
    expect(summary).toMatchObject({ openCount: 2, nextDueOn: null });
  });

  it('does not reorder or change the purchases it was given', () => {
    const purchases = [
      purchase({ id: 'b', dueOn: '2026-12-01' }),
      purchase({ id: 'a', dueOn: '2026-11-01' }),
    ];
    const copy = purchases.map((p) => ({ ...p }));
    summariseAccounts([{ balance: 0, purchases, hasActivity: true }]);
    expect(purchases).toEqual(copy);
  });
});
