import 'server-only';

import type { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { FIRST_LESSON } from '@/schemas/BillingSchema';

import { startBillingIfUnset } from './billing-start';
import { chargeHeldFirstLesson, releaseHeldFirstLesson } from './first-lesson-held';
import { initialInvoiceStatus, syncPurchaseInvoice } from './invoice-sync';
import { invoicingFromEnv } from './invoicing';
import type { Sale } from './package-sale';

const log = createLogger('store-sale');

/** Only `package_purchases_first_lesson_once_idx` can refuse a new sale this way. */
const UNIQUE_VIOLATION = '23505';

export const FIRST_LESSON_ALREADY_SOLD = 'First lesson already sold';

type AdminClient = ReturnType<typeof createAdminClient>;

type StoredSale = { purchaseId: string } | { error: string };

/**
 * Store an unpaid sale and do what every new sale needs: start counting held
 * lessons if the teacher has not set the day, and issue the invoice. An inFakt
 * failure never undoes the sale. `createdBy` is null when Strummy made the sale
 * by itself, after a booking. The caller has checked that this teacher may sell
 * to this student (`loadSale`).
 */
export async function storeSale(
  admin: AdminClient,
  { sale, teacherId, createdBy }: { sale: Sale; teacherId: string; createdBy: string | null }
): Promise<StoredSale> {
  const invoicing = invoicingFromEnv();
  const { data, error } = await admin
    .from('package_purchases')
    .insert({
      ...sale,
      teacher_id: teacherId,
      invoice_status: initialInvoiceStatus(invoicing),
      created_by: createdBy,
    })
    .select('id')
    .single();
  if (error?.code === UNIQUE_VIOLATION) return { error: FIRST_LESSON_ALREADY_SOLD };
  if (error) {
    log.error('Failed to create package purchase', { error });
    return { error: 'Could not save' };
  }

  await startBillingIfUnset(admin, teacherId, new Date());
  if (sale.kind === FIRST_LESSON) {
    const pair = { teacherId, studentId: sale.student_id };
    await chargeHeldFirstLesson(admin, { ...pair, purchaseId: data.id });
  }
  await syncPurchaseInvoice({ admin, invoicing }, data.id);
  return { purchaseId: data.id };
}

/**
 * Withdraw a sale that was never paid; a paid one stays, it is in the ledger.
 * With an invoice issued, its payment link is turned off in inFakt; the invoice
 * itself stays there for the teacher to delete or correct.
 */
export async function withdrawSale(
  admin: AdminClient,
  { purchaseId, teacherId }: { purchaseId: string; teacherId: string }
): Promise<{ purchaseId: string; studentId: string } | { error: string }> {
  const { data, error } = await admin
    .from('package_purchases')
    .update({ status: 'cancelled' })
    .eq('id', purchaseId)
    .eq('teacher_id', teacherId)
    .eq('status', 'pending')
    .select('id, student_id')
    .maybeSingle();
  if (error) {
    log.error('Failed to cancel package purchase', { error });
    return { error: 'Could not save' };
  }
  if (!data) return { error: 'Purchase is not awaiting payment' };

  await releaseHeldFirstLesson(admin, { purchaseId: data.id, teacherId });
  await syncPurchaseInvoice({ admin, invoicing: invoicingFromEnv() }, data.id);
  return { purchaseId: data.id, studentId: data.student_id };
}
