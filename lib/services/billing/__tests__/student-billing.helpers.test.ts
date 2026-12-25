import { addDays, dueOnFor, warsawToday } from '../billing-dates';
import { balanceState, toLedgerEntry, toPurchase } from '../student-billing.helpers';

describe('toPurchase', () => {
  it('maps a sale row with its invoice fields to camelCase', () => {
    expect(
      toPurchase({
        id: 'p1',
        description: 'Karnet 4',
        lesson_count: 4,
        amount_cents: 48000,
        status: 'pending',
        payment_method: null,
        payment_url: 'https://pay.example.test/x',
        invoice_status: 'failed',
        invoice_number: null,
        invoice_error: 'no_bank_account: No bank account configured in inFakt.',
        due_on: '2026-12-05',
        paid_at: null,
        created_at: '2026-11-28T10:00:00Z',
      })
    ).toEqual({
      id: 'p1',
      description: 'Karnet 4',
      lessonCount: 4,
      amountCents: 48000,
      status: 'pending',
      paymentMethod: null,
      paymentUrl: 'https://pay.example.test/x',
      invoiceStatus: 'failed',
      invoiceNumber: null,
      invoiceError: 'no_bank_account: No bank account configured in inFakt.',
      dueOn: '2026-12-05',
      paidAt: null,
      createdAt: '2026-11-28T10:00:00Z',
    });
  });
});

describe('balanceState', () => {
  it('words credit, zero and lessons to pay for', () => {
    expect(balanceState(3)).toEqual({ kind: 'credit', lessons: 3 });
    expect(balanceState(0)).toEqual({ kind: 'zero' });
    expect(balanceState(-2)).toEqual({ kind: 'due', lessons: 2 });
  });
});

describe('toLedgerEntry', () => {
  const row = {
    id: 'e1',
    delta: -1,
    reason: 'lesson',
    created_at: '2026-11-14T10:00:00Z',
    note: null,
  };

  it('reads an embed returned as an object', () => {
    const entry = toLedgerEntry({
      ...row,
      lesson: { scheduled_at: '2026-11-13T16:00:00Z' },
      purchase: null,
    });
    expect(entry.lessonAt).toBe('2026-11-13T16:00:00Z');
    expect(entry.purchaseDescription).toBeNull();
    expect(entry.isAbsence).toBe(false);
  });

  it('tells a counted absence from a held lesson', () => {
    const lesson = { scheduled_at: '2026-11-13T16:00:00Z', status: 'CANCELLED' };
    expect(toLedgerEntry({ ...row, lesson, purchase: null }).isAbsence).toBe(true);
  });

  it('reads an embed typed as an array', () => {
    const entry = toLedgerEntry({
      ...row,
      reason: 'purchase',
      delta: 4,
      lesson: [],
      purchase: [{ description: 'Karnet 4' }],
    });
    expect(entry.lessonAt).toBeNull();
    expect(entry.purchaseDescription).toBe('Karnet 4');
  });
});

describe('billing dates', () => {
  it('uses the Warsaw calendar day', () => {
    // 23:30 UTC on 31 Oct is already 1 Nov in Warsaw (UTC+1 in winter).
    expect(warsawToday(new Date('2026-10-31T23:30:00Z'))).toBe('2026-11-01');
    expect(warsawToday(new Date('2026-10-31T22:30:00Z'))).toBe('2026-10-31');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2026-02-26', 3)).toBe('2026-03-01');
  });

  it('puts the due date the payment term after today', () => {
    expect(dueOnFor(new Date('2026-11-14T12:00:00Z'), 7)).toBe('2026-11-21');
    expect(dueOnFor(new Date('2026-11-14T12:00:00Z'), 0)).toBe('2026-11-14');
  });
});
