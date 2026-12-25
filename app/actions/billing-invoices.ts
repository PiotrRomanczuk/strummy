'use server';

import { revalidatePath } from 'next/cache';

import { createAdminClient } from '@/lib/supabase/admin';
import { createLogger } from '@/lib/logger';
import { teachesStudent } from '@/lib/access/teacher-student-check';
import { requireBillingTeacher } from '@/lib/services/billing/billing-auth';
import {
  moveWaitingPurchases,
  syncPurchaseInvoice,
  syncWaitingPurchases,
} from '@/lib/services/billing/invoice-sync';
import { invoicingFromEnv } from '@/lib/services/billing/invoicing';
import { PAYER_COLUMNS, payerEmailOf, payerIdOf } from '@/lib/services/billing/payer';
import {
  BillingCustomerSchema,
  PackagePurchaseIdSchema,
  type BillingCustomerInput,
} from '@/schemas/BillingSchema';

const log = createLogger('billing-invoices');

/** Postgres unique_violation: that inFakt client already belongs to someone else. */
const UNIQUE_VIOLATION = '23505';

const revalidateStudent = (studentId: string) => revalidatePath(`/dashboard/users/${studentId}`);

/** "Ponów": do whatever inFakt step this sale is still missing. */
export async function retryPurchaseInvoice(input: {
  purchaseId: string;
}): Promise<{ purchaseId: string } | { error: string }> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = PackagePurchaseIdSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };

  const admin = createAdminClient();
  const { data: purchase } = await admin
    .from('package_purchases')
    .select('id, student_id')
    .eq('id', parsed.data.purchaseId)
    .eq('teacher_id', auth.teacherId)
    .maybeSingle();
  if (!purchase) return { error: 'Purchase not found' };

  await syncPurchaseInvoice({ admin, invoicing: invoicingFromEnv() }, purchase.id);
  revalidateStudent(purchase.student_id);
  return { purchaseId: purchase.id };
}

/**
 * Save who the student's invoices are made out to: the linked parent, or the
 * student. Name and city go to inFakt only; Strummy keeps the inFakt client id.
 * Then every sale of this payer that waited for it is invoiced: the caller's
 * own sales, or all for an admin.
 */
export async function saveBillingCustomer(
  input: BillingCustomerInput
): Promise<{ ok: true } | { error: string }> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = BillingCustomerSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };
  const { studentId, firstName, lastName, city } = parsed.data;

  const admin = createAdminClient();
  const { data: student } = await admin
    .from('profiles')
    .select(PAYER_COLUMNS)
    .eq('id', studentId)
    .eq('is_student', true)
    .maybeSingle();
  if (!student) return { error: 'Student not found' };
  if (!auth.isAdmin && !(await teachesStudent(admin, auth.teacherId, studentId))) {
    return { error: 'Student not found' };
  }

  const payerId = payerIdOf(student);
  const { data: payer } = await admin
    .from('profiles')
    .select('is_shadow, email, invite_email')
    .eq('id', payerId)
    .single();
  const email = payer ? payerEmailOf(payer) : null;

  const invoicing = invoicingFromEnv();
  if (invoicing.status !== 'ready') return { error: 'inFakt is not configured' };

  const client = await invoicing.client.findOrCreateClient({
    firstName,
    lastName,
    city,
    ...(email ? { email } : {}),
  });
  if (!client.ok) return { error: client.error.message };

  const { error } = await admin
    .from('billing_customers')
    .upsert({ profile_id: payerId, infakt_client_id: String(client.value.id) });
  if (error) {
    log.error('Failed to save the billing customer', { error });
    return {
      error: error.code === UNIQUE_VIOLATION ? 'inFakt client already linked' : error.message,
    };
  }

  const teacherId = auth.isAdmin ? null : auth.teacherId;
  await moveWaitingPurchases(admin, { studentId, payerId, teacherId });
  await syncWaitingPurchases({ admin, invoicing }, payerId, teacherId);

  revalidateStudent(studentId);
  return { ok: true };
}
