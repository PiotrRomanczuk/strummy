'use server';

import { revalidatePath } from 'next/cache';

import { createLogger } from '@/lib/logger';
import { requireBillingTeacher } from '@/lib/services/billing/billing-auth';
import { warsawToday } from '@/lib/services/billing/billing-dates';
import { createAdminClient } from '@/lib/supabase/admin';
import { PackageExpirySchema, type PackageExpiryInput } from '@/schemas/BillingSchema';

const log = createLogger('billing-validity');

type ValidityResult = { ok: true } | { error: string };

const REFUSALS: Record<string, string> = {
  not_found: 'Purchase not found',
  not_paid: 'Purchase is not paid',
  before_payment: 'The last day is before the payment',
};

/**
 * Move the last day of a paid package, or lift the limit. Lessons that already
 * expired come back when the new day has not passed yet.
 */
export async function setPackageExpiry(input: PackageExpiryInput): Promise<ValidityResult> {
  const auth = await requireBillingTeacher();
  if ('error' in auth) return auth;
  const parsed = PackageExpirySchema.safeParse(input);
  if (!parsed.success) return { error: 'Invalid request' };

  // Only the server writes to the ledger; the function checks that the sale is this teacher's.
  const { data, error } = await createAdminClient()
    .rpc('set_package_expiry', {
      p_purchase_id: parsed.data.purchaseId,
      p_teacher_id: auth.teacherId,
      // The generated type does not know that the argument may be null (no limit).
      p_expires_on: (parsed.data.expiresOn || null) as string,
      p_today: warsawToday(new Date()),
    })
    .single();
  if (error || !data) {
    log.error('Failed to change the last day of a package', { error });
    return { error: 'Could not save' };
  }
  if (data.outcome !== 'changed') return { error: REFUSALS[data.outcome] ?? 'Could not save' };
  revalidatePath(`/dashboard/users/${data.settled_student_id}`);
  return { ok: true };
}
