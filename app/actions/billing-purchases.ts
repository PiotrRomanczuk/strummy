'use server';

import { revalidatePath } from 'next/cache';

import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { requireBillingTeacher } from '@/lib/services/billing/billing-auth';
import { startBillingIfUnset } from '@/lib/services/billing/billing-start';
import {
  chargeHeldFirstLesson,
  releaseHeldFirstLesson,
} from '@/lib/services/billing/first-lesson-held';
import { settlePurchase } from '@/lib/services/billing/invoice-settle';
import { initialInvoiceStatus, syncPurchaseInvoice } from '@/lib/services/billing/invoice-sync';
import { invoicingFromEnv } from '@/lib/services/billing/invoicing';
import { loadSale } from '@/lib/services/billing/package-sale';
import {
  FIRST_LESSON,
  PackagePurchaseCreateSchema,
  PackagePurchaseIdSchema,
  PackagePurchasePaidSchema,
  type PackagePurchaseCreateInput,
  type PackagePurchasePaidInput,
} from '@/schemas/BillingSchema';

const log = createLogger('billing-purchases');

/** Only `package_purchases_first_lesson_once_idx` can refuse a new sale this way. */
const UNIQUE_VIOLATION = '23505';

type PurchaseResult = { purchaseId: string } | { error: string };

const revalidateStudent = (studentId: string) => revalidatePath(`/dashboard/users/${studentId}`);

/**
 * Sell a package from the caller's price list, or the separately paid first
 * lesson (once per student). The price is fixed now — the
 * student's own `lesson_rate` overrides the list price — and copied into the
 * sale, so later price-list edits never change it. The first sale also starts
 * the counting of held lessons when the teacher has not set the day.
 *
 * With inFakt configured the sale starts as `pending` and its invoice is
 * issued right away; an inFakt failure never undoes the sale, it only leaves
 * `invoice_status = failed` for "Ponów". Without a key the sale is `skipped`
 * and stays so: a package sold that way is never invoiced by surprise.
 */
export async function createPackagePurchase(
  input: PackagePurchaseCreateInput
): Promise<PurchaseResult> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = PackagePurchaseCreateSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };

  const admin = createAdminClient();
  const sale = await loadSale(admin, { ...auth, ...parsed.data });
  if ('error' in sale) return sale;
  const invoicing = invoicingFromEnv();

  const { data, error } = await admin
    .from('package_purchases')
    .insert({
      ...sale,
      teacher_id: auth.teacherId,
      invoice_status: initialInvoiceStatus(invoicing),
      created_by: auth.teacherId,
    })
    .select('id')
    .single();
  if (error?.code === UNIQUE_VIOLATION) return { error: 'First lesson already sold' };
  if (error) {
    log.error('Failed to create package purchase', { error });
    return { error: 'Could not save' };
  }

  await startBillingIfUnset(admin, auth.teacherId, new Date());
  if (sale.kind === FIRST_LESSON) {
    const pair = { teacherId: auth.teacherId, studentId: sale.student_id };
    await chargeHeldFirstLesson(admin, { ...pair, purchaseId: data.id });
  }
  await syncPurchaseInvoice({ admin, invoicing }, data.id);
  revalidateStudent(sale.student_id);
  return { purchaseId: data.id };
}

/**
 * Record that a package was paid (transfer, cash, other) and credit its
 * lessons — exactly once, however often it is clicked (`settlePurchase`).
 * With an invoice issued, the invoice is then marked paid in inFakt too, so
 * the two never disagree; if inFakt refuses, the invoice shows "Ponów" and
 * the daily sync tries again.
 */
export async function markPackagePurchasePaid(
  input: PackagePurchasePaidInput
): Promise<PurchaseResult> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = PackagePurchasePaidSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };

  const admin = createAdminClient();
  const settled = await settlePurchase(admin, {
    purchaseId: parsed.data.purchaseId,
    method: parsed.data.method,
    paidAt: new Date().toISOString(),
    actorId: auth.teacherId,
    teacherId: auth.teacherId,
  });
  if ('error' in settled) return settled;

  await syncPurchaseInvoice({ admin, invoicing: invoicingFromEnv() }, settled.purchaseId);
  revalidateStudent(settled.studentId);
  return { purchaseId: settled.purchaseId };
}

/**
 * Withdraw a package that was never paid. A paid one stays: it is in the
 * ledger. With an invoice issued, its payment link is turned off in inFakt;
 * the invoice itself stays there for the teacher to delete or correct.
 */
export async function cancelPackagePurchase(input: {
  purchaseId: string;
}): Promise<PurchaseResult> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = PackagePurchaseIdSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };

  const admin = createAdminClient();
  const { data, error } = await admin
    .from('package_purchases')
    .update({ status: 'cancelled' })
    .eq('id', parsed.data.purchaseId)
    .eq('teacher_id', auth.teacherId)
    .eq('status', 'pending')
    .select('id, student_id')
    .maybeSingle();
  if (error) {
    log.error('Failed to cancel package purchase', { error });
    return { error: 'Could not save' };
  }
  if (!data) return { error: 'Purchase is not awaiting payment' };

  await releaseHeldFirstLesson(admin, { purchaseId: data.id, teacherId: auth.teacherId });
  await syncPurchaseInvoice({ admin, invoicing: invoicingFromEnv() }, data.id);
  revalidateStudent(data.student_id);
  return { purchaseId: data.id };
}
