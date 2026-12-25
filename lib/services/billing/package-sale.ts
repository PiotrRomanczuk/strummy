import type { createAdminClient } from '@/lib/supabase/admin';
import { teachesStudent } from '@/lib/access/teacher-student-check';
import type { PackagePurchaseCreateInput } from '@/schemas/BillingSchema';

import { DEFAULT_PAYMENT_TERM_DAYS } from './billing-queries';

type AdminClient = ReturnType<typeof createAdminClient>;

export type Sale = {
  pkg: { id: string; name: string; lesson_count: number; price_cents: number };
  student: { id: string; lesson_rate: number | null };
  paymentTermDays: number;
};

/** The package (the caller's own, still on sale), the student and the payment term of a sale. */
export async function loadSale(
  admin: AdminClient,
  teacherId: string,
  isAdmin: boolean,
  input: PackagePurchaseCreateInput
): Promise<Sale | { error: string }> {
  const [pkg, student, settings] = await Promise.all([
    admin
      .from('lesson_packages')
      .select('id, name, lesson_count, price_cents')
      .eq('id', input.packageId)
      .eq('teacher_id', teacherId)
      .eq('is_active', true)
      .maybeSingle(),
    admin
      .from('profiles')
      .select('id, lesson_rate')
      .eq('id', input.studentId)
      .eq('is_student', true)
      .maybeSingle(),
    admin
      .from('billing_settings')
      .select('payment_term_days')
      .eq('teacher_id', teacherId)
      .maybeSingle(),
  ]);
  if (!pkg.data) return { error: 'Package not found' };
  if (!student.data) return { error: 'Student not found' };
  if (!isAdmin && !(await teachesStudent(admin, teacherId, student.data.id))) {
    return { error: 'Student not found' };
  }
  return {
    pkg: pkg.data,
    student: student.data,
    paymentTermDays: settings.data?.payment_term_days ?? DEFAULT_PAYMENT_TERM_DAYS,
  };
}
