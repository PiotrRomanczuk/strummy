import type { createAdminClient } from '@/lib/supabase/admin';
import { teachesStudent } from '@/lib/access/teacher-student-check';
import { FIRST_LESSON } from '@/schemas/BillingSchema';

import { dueOnFor } from './billing-dates';
import { DEFAULT_PAYMENT_TERM_DAYS } from './billing-queries';
import { packagePriceCents } from './package-price';
import { payerIdOf } from './payer';
import type { PurchaseKind } from './student-billing.helpers';

type AdminClient = ReturnType<typeof createAdminClient>;

type Settings = { payment_term_days: number; first_lesson_price_cents: number | null } | null;

/** What is being sold, as it is copied into the sale. */
type SoldItem = {
  kind: PurchaseKind;
  package_id: string | null;
  description: string;
  lesson_count: number;
  amount_cents: number;
  /** Days from the payment; null: no limit. */
  valid_days: number | null;
};

export type Sale = SoldItem & { student_id: string; payer_id: string; due_on: string };

type SaleRequest = {
  teacherId: string;
  isAdmin: boolean;
  studentId: string;
  /** A package of the teacher's price list, or `first_lesson`. */
  packageId: string;
};

/** The name on the sale and on its invoice, whatever language the teacher's screen is in. */
const FIRST_LESSON_NAME = 'Pierwsza lekcja';

/**
 * Everything a new sale row says about the item, the student and the payment
 * term — or why this teacher cannot sell it to this student.
 */
export async function loadSale(
  admin: AdminClient,
  { teacherId, isAdmin, studentId, packageId }: SaleRequest
): Promise<Sale | { error: string }> {
  const [student, settings] = await Promise.all([
    admin
      .from('profiles')
      .select('id, parent_id, lesson_rate')
      .eq('id', studentId)
      .eq('is_student', true)
      .maybeSingle(),
    admin
      .from('billing_settings')
      .select('payment_term_days, first_lesson_price_cents')
      .eq('teacher_id', teacherId)
      .maybeSingle(),
  ]);
  const item =
    packageId === FIRST_LESSON
      ? firstLesson(settings.data)
      : await packageOnSale(admin, teacherId, packageId, student.data?.lesson_rate ?? null);
  if ('error' in item) return item;
  if (!student.data) return { error: 'Student not found' };
  if (!isAdmin && !(await teachesStudent(admin, teacherId, student.data.id))) {
    return { error: 'Student not found' };
  }
  const paymentTermDays = settings.data?.payment_term_days ?? DEFAULT_PAYMENT_TERM_DAYS;
  return {
    ...item,
    student_id: student.data.id,
    payer_id: payerIdOf(student.data),
    due_on: dueOnFor(new Date(), paymentTermDays),
  };
}

/** The first lesson has its own price; the student's rate is for the lessons after it. */
function firstLesson(settings: Settings): SoldItem | { error: string } {
  const price = settings?.first_lesson_price_cents ?? null;
  if (price === null) return { error: 'First lesson price is not set' };
  return {
    kind: FIRST_LESSON,
    package_id: null,
    description: FIRST_LESSON_NAME,
    lesson_count: 1,
    amount_cents: price,
    valid_days: null,
  };
}

/** The caller's own package, still on sale, priced for the student. */
async function packageOnSale(
  admin: AdminClient,
  teacherId: string,
  packageId: string,
  lessonRate: number | null
): Promise<SoldItem | { error: string }> {
  const { data: pkg } = await admin
    .from('lesson_packages')
    .select('id, name, lesson_count, price_cents, valid_days')
    .eq('id', packageId)
    .eq('teacher_id', teacherId)
    .eq('is_active', true)
    .maybeSingle();
  if (!pkg) return { error: 'Package not found' };
  return {
    kind: 'package',
    package_id: pkg.id,
    description: pkg.name,
    lesson_count: pkg.lesson_count,
    amount_cents: packagePriceCents({
      lessonRate,
      lessonCount: pkg.lesson_count,
      priceCents: pkg.price_cents,
    }),
    valid_days: pkg.valid_days,
  };
}
