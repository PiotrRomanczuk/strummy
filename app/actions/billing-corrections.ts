'use server';

import { revalidatePath } from 'next/cache';

import { teachesStudent } from '@/lib/access/teacher-student-check';
import { createLogger } from '@/lib/logger';
import { requireBillingTeacher } from '@/lib/services/billing/billing-auth';
import { startBillingIfUnset } from '@/lib/services/billing/billing-start';
import { createAdminClient } from '@/lib/supabase/admin';
import {
  BalanceCorrectionSchema,
  PackagePurchaseIdSchema,
  type BalanceCorrectionInput,
} from '@/schemas/BillingSchema';

const log = createLogger('billing-corrections');

type CorrectionResult = { ok: true } | { error: string };

/** What the two database functions answer when they change nothing. */
const REFUSALS: Record<string, string> = {
  not_found: 'Purchase not found',
  not_paid: 'Purchase is not paid',
  has_invoice: 'The invoice is already paid in inFakt',
  expired: 'The package has expired',
  nothing_left: 'Every lesson of this package was held',
};

const revalidateStudent = (studentId: string) => revalidatePath(`/dashboard/users/${studentId}`);

/** A payment recorded by mistake: the sale awaits payment again, its credit is gone. */
export async function undoPackagePayment(input: { purchaseId: string }): Promise<CorrectionResult> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = PackagePurchaseIdSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };

  const { data, error } = await createAdminClient()
    .rpc('undo_package_payment', {
      p_purchase_id: parsed.data.purchaseId,
      p_teacher_id: auth.teacherId,
    })
    .single();
  return finish(data, error, 'undone');
}

/**
 * Give back the lessons a student did not use. The sale is kept as `refunded`
 * with the amount returned; the money itself is handed over outside Strummy,
 * and an inFakt invoice is corrected there.
 */
export async function refundPackagePurchase(input: {
  purchaseId: string;
}): Promise<CorrectionResult> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = PackagePurchaseIdSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };

  const { data, error } = await createAdminClient()
    .rpc('refund_package_purchase', {
      p_purchase_id: parsed.data.purchaseId,
      p_teacher_id: auth.teacherId,
      p_actor_id: auth.teacherId,
    })
    .single();
  return finish(data, error, 'refunded');
}

function finish(
  data: { settled_student_id: string; outcome: string } | null,
  error: { message: string } | null,
  done: string
): CorrectionResult {
  if (error || !data) {
    log.error('Failed to correct a package payment', { error });
    return { error: 'Could not save' };
  }
  if (data.outcome !== done) return { error: REFUSALS[data.outcome] ?? 'Could not save' };
  revalidateStudent(data.settled_student_id);
  return { ok: true };
}

/**
 * Add or take lessons by hand: an opening balance from before Strummy, or a
 * mistake. The note is required, because the student reads it in their history.
 * The entry goes to the caller's own account with the student, so an admin too
 * must teach them: on anyone else it would open a second, meaningless balance.
 */
export async function correctLessonBalance(
  input: BalanceCorrectionInput
): Promise<CorrectionResult> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = BalanceCorrectionSchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };
  const { studentId, delta, note } = parsed.data;

  const admin = createAdminClient();
  const { data: student } = await admin
    .from('profiles')
    .select('id')
    .eq('id', studentId)
    .eq('is_student', true)
    .maybeSingle();
  if (!student || !(await teachesStudent(admin, auth.teacherId, studentId))) {
    return { error: 'Student not found' };
  }

  const { error } = await admin.from('lesson_credit_entries').insert({
    teacher_id: auth.teacherId,
    student_id: studentId,
    delta,
    reason: 'manual',
    note,
    created_by: auth.teacherId,
  });
  if (error) {
    log.error('Failed to correct a lesson balance', { error });
    return { error: 'Could not save' };
  }
  await startBillingIfUnset(admin, auth.teacherId, new Date());
  revalidateStudent(studentId);
  return { ok: true };
}
