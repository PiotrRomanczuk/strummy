/**
 * Row shapes of the student billing tab and the mapping from database rows.
 * Free of server-only imports, so client components can import the types.
 */

export type PurchaseStatus = 'pending' | 'paid' | 'cancelled' | 'refunded';
/**
 * pending: not in inFakt yet · issuing: being issued, or (with invoiceError)
 * awaiting a manual check · issued · failed: see invoiceError · skipped: never invoiced.
 */
export type InvoiceStatus = 'pending' | 'issuing' | 'issued' | 'failed' | 'skipped';
export type LedgerReason = 'purchase' | 'lesson' | 'manual' | 'refund' | 'expiry';

export type PurchaseKind = 'package' | 'first_lesson';

export type StudentPurchase = {
  id: string;
  kind: PurchaseKind;
  description: string;
  lessonCount: number;
  amountCents: number;
  status: PurchaseStatus;
  paymentMethod: string | null;
  /** inFakt's online payment link; null until an invoice with a link exists. */
  paymentUrl: string | null;
  invoiceStatus: InvoiceStatus;
  invoiceNumber: string | null;
  /** `code: message`, see lib/services/billing/invoice-error.ts. */
  invoiceError: string | null;
  dueOn: string | null;
  paidAt: string | null;
  /** Money given back for a `refunded` sale. */
  refundedCents: number | null;
  /** Days the package can be used, counted from the payment. Null: no limit. */
  validDays: number | null;
  /** The last day it can be used, `YYYY-MM-DD`; set when it is paid. */
  expiresOn: string | null;
  createdAt: string;
};

export type LedgerEntry = {
  id: string;
  delta: number;
  reason: LedgerReason;
  createdAt: string;
  /** The lesson's start for `lesson` entries. */
  lessonAt: string | null;
  /** The lesson did not take place and the teacher counted it anyway. */
  isAbsence?: boolean;
  /** The package's name for `purchase` entries. */
  purchaseDescription: string | null;
  note: string | null;
};

type PurchaseRow = {
  id: string;
  kind: string;
  description: string;
  lesson_count: number;
  amount_cents: number;
  status: string;
  payment_method: string | null;
  payment_url: string | null;
  invoice_status: string;
  invoice_number: string | null;
  invoice_error: string | null;
  due_on: string | null;
  paid_at: string | null;
  refunded_cents: number | null;
  valid_days: number | null;
  expires_on: string | null;
  created_at: string;
};

type LedgerRow = {
  id: string;
  delta: number;
  reason: string;
  created_at: string;
  note: string | null;
  // PostgREST returns a many-to-one embed as an object; the generated client
  // types it as an array. Accept both.
  lesson: OneOf<{ scheduled_at: string; status?: string }>;
  purchase: OneOf<{ description: string }>;
};

type OneOf<T> = T | T[] | null;
const one = <T>(value: OneOf<T>): T | null => (Array.isArray(value) ? (value[0] ?? null) : value);

export const toPurchase = (row: PurchaseRow): StudentPurchase => ({
  id: row.id,
  kind: row.kind as PurchaseKind,
  description: row.description,
  lessonCount: row.lesson_count,
  amountCents: row.amount_cents,
  // The database constrains kind, status and invoice_status to these values.
  status: row.status as PurchaseStatus,
  paymentMethod: row.payment_method,
  paymentUrl: row.payment_url,
  invoiceStatus: row.invoice_status as InvoiceStatus,
  invoiceNumber: row.invoice_number,
  invoiceError: row.invoice_error,
  dueOn: row.due_on,
  paidAt: row.paid_at,
  refundedCents: row.refunded_cents,
  validDays: row.valid_days,
  expiresOn: row.expires_on,
  createdAt: row.created_at,
});

export const toLedgerEntry = (row: LedgerRow): LedgerEntry => ({
  id: row.id,
  delta: row.delta,
  reason: row.reason as LedgerReason,
  createdAt: row.created_at,
  lessonAt: one(row.lesson)?.scheduled_at ?? null,
  isAbsence: one(row.lesson)?.status === 'CANCELLED',
  purchaseDescription: one(row.purchase)?.description ?? null,
  note: row.note,
});

/** How the tab words a balance: lessons left, nothing left, or lessons to pay for. */
export type BalanceState =
  { kind: 'credit'; lessons: number } | { kind: 'zero' } | { kind: 'due'; lessons: number };

export const balanceState = (balance: number): BalanceState => {
  if (balance > 0) return { kind: 'credit', lessons: balance };
  if (balance < 0) return { kind: 'due', lessons: -balance };
  return { kind: 'zero' };
};

/**
 * What refunding a sale would give back now: the lessons still left on the
 * balance (never more than were sold) and their even share of the price. The
 * same rule as `refund_package_purchase` in the database, which decides.
 */
export function refundPreview(
  sale: Pick<StudentPurchase, 'lessonCount' | 'amountCents'>,
  balance: number
): { lessons: number; cents: number } | null {
  const lessons = Math.min(sale.lessonCount, balance);
  if (lessons <= 0) return null;
  return { lessons, cents: Math.round((sale.amountCents * lessons) / sale.lessonCount) };
}

/** The last day of a paid package has passed; what was left of it is gone from the balance. */
export const isExpired = (
  sale: Pick<StudentPurchase, 'status' | 'expiresOn'>,
  today: string
): boolean => sale.status === 'paid' && sale.expiresOn !== null && sale.expiresOn < today;

/** The last day of the paid package that expires first, today included; null when none has a limit. */
export function nextToExpire(
  purchases: Pick<StudentPurchase, 'status' | 'expiresOn'>[],
  today: string
): string | null {
  const days = purchases
    .filter((sale) => sale.status === 'paid' && !isExpired(sale, today))
    .flatMap((sale) => sale.expiresOn ?? []);
  return days.sort()[0] ?? null;
}

/** inFakt already holds the payment, so Strummy cannot pretend it never happened. */
export const canUndoPayment = (sale: StudentPurchase): boolean =>
  sale.status === 'paid' && sale.paymentMethod !== 'infakt' && !sale.invoiceNumber;
