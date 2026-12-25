'use server';

import { revalidatePath } from 'next/cache';

import { createAdminClient } from '@/lib/supabase/admin';
import { requireBillingTeacher } from '@/lib/services/billing/billing-auth';
import { settlePurchase } from '@/lib/services/billing/invoice-settle';
import { syncPurchaseInvoice } from '@/lib/services/billing/invoice-sync';
import { invoicingFromEnv } from '@/lib/services/billing/invoicing';
import { loadSale } from '@/lib/services/billing/package-sale';
import { storeSale, withdrawSale } from '@/lib/services/billing/store-sale';
import {
  PackagePurchaseCreateSchema,
  PackagePurchaseIdSchema,
  PackagePurchasePaidSchema,
  type PackagePurchaseCreateInput,
  type PackagePurchasePaidInput,
} from '@/schemas/BillingSchema';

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

  const stored = await storeSale(admin, {
    sale,
    teacherId: auth.teacherId,
    createdBy: auth.teacherId,
  });
  if ('error' in stored) return stored;
  revalidateStudent(sale.student_id);
  return stored;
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

  const withdrawn = await withdrawSale(createAdminClient(), {
    purchaseId: parsed.data.purchaseId,
    teacherId: auth.teacherId,
  });
  if ('error' in withdrawn) return withdrawn;
  revalidateStudent(withdrawn.studentId);
  return { purchaseId: withdrawn.purchaseId };
}
