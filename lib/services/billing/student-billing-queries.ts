import { createClient } from '@/lib/supabase/server';

import { getBillingSettings, getLessonPackages } from './billing-queries';
import { invoicingFromEnv } from './invoicing';
import { withLessonsLeft } from './package-lessons-left';
import { packagePriceCents } from './package-price';
import { PAYER_COLUMNS, payerIdOf } from './payer';
import { getStudentAccount } from './student-account-queries';
import type { LedgerEntry, StudentPurchase } from './student-billing.helpers';

/** A package the teacher can sell to this student, priced for them. */
export type SellablePackage = { id: string; name: string; lessonCount: number; priceCents: number };

export type StudentBilling = {
  /** A query failed: balance and history are not to be trusted, show an error instead. */
  hasLoadError: boolean;
  /** Lessons left; negative = lessons held and not paid for yet. */
  balance: number;
  /** False until the teacher sets a billing start date — held lessons are not counted yet. */
  isCounting: boolean;
  purchases: StudentPurchase[];
  ledger: LedgerEntry[];
  packages: SellablePackage[];
  /** Price of the first lesson while it can still be sold to this student; null otherwise. */
  firstLessonPriceCents: number | null;
  buyer: BuyerState;
};

/** "Dane do faktury": shown only when this deployment sends invoices to inFakt. */
export type BuyerState = {
  isInvoicingEnabled: boolean;
  /** The payer already has an inFakt client: invoices can be issued. */
  hasBuyer: boolean;
  /** The linked parent pays, not the student. */
  isParent: boolean;
  /** Prefill for the form, from the payer's profile. */
  firstName: string;
  lastName: string;
};

async function getBuyerState(studentId: string): Promise<BuyerState> {
  const isInvoicingEnabled = invoicingFromEnv().status !== 'skipped';
  if (!isInvoicingEnabled) {
    return { isInvoicingEnabled, isParent: false, hasBuyer: false, firstName: '', lastName: '' };
  }
  const supabase = await createClient();
  const { data: student } = await supabase
    .from('profiles')
    .select(PAYER_COLUMNS)
    .eq('id', studentId)
    .maybeSingle();
  const payerId = student ? payerIdOf(student) : studentId;
  const [customer, profile] = await Promise.all([
    supabase.from('billing_customers').select('profile_id').eq('profile_id', payerId).maybeSingle(),
    supabase.from('profiles').select('first_name, last_name').eq('id', payerId).maybeSingle(),
  ]);
  return {
    isInvoicingEnabled,
    isParent: payerId !== studentId,
    hasBuyer: Boolean(customer.data),
    firstName: profile.data?.first_name ?? '',
    lastName: profile.data?.last_name ?? '',
  };
}

/** Everything the teacher's "Rozliczenia" tab shows for one student. */
export async function getStudentBilling(
  studentId: string,
  teacherProfileId: string
): Promise<StudentBilling> {
  const [account, packages, settings, buyer] = await Promise.all([
    getStudentAccount(studentId, teacherProfileId),
    getLessonPackages(teacherProfileId),
    getBillingSettings(teacherProfileId),
    getBuyerState(studentId),
  ]);

  return {
    hasLoadError: account.hasLoadError,
    balance: account.balance,
    isCounting: settings.billingStartOn !== null,
    purchases: await withLessonsLeft(studentId, teacherProfileId, account.purchases),
    ledger: account.ledger,
    buyer,
    firstLessonPriceCents: account.purchases.some(
      (sale) => sale.kind === 'first_lesson' && sale.status !== 'cancelled'
    )
      ? null
      : settings.firstLessonPriceCents,
    packages: packages
      .filter((pkg) => pkg.isActive)
      .map((pkg) => ({
        id: pkg.id,
        name: pkg.name,
        lessonCount: pkg.lessonCount,
        priceCents: packagePriceCents({
          lessonRate: account.lessonRate,
          lessonCount: pkg.lessonCount,
          priceCents: pkg.priceCents,
        }),
      })),
  };
}
