import 'server-only';

import { DEFAULT_LOCALE, isAppLocale } from '@/i18n/locales';
import { addDays, formatBillingDay, warsawToday } from '@/lib/services/billing/billing-dates';
import { formatPln } from '@/lib/services/billing/package-price';
import { payerEmailOf } from '@/lib/services/billing/payer';

import { LOOK_BACK_DAYS, type AdminClient, type BillingNotice } from './billing-notice';

const COLUMNS = `id, teacher_id, student_id, payer_id, description, amount_cents, status, due_on, payment_url,
  teacher:profiles!package_purchases_teacher_id_fkey(locale),
  student:profiles!package_purchases_student_id_fkey(full_name),
  payer:profiles!package_purchases_payer_id_fkey(locale, is_shadow, email, invite_email)`;

const localeOf = (value: string | null | undefined) =>
  isAppLocale(value) ? value : DEFAULT_LOCALE;

/** Unpaid sales that are new or just past their date, and sales just paid through inFakt. */
async function readSales(admin: AdminClient, now: Date) {
  const today = warsawToday(now);
  const since = new Date(now.getTime() - LOOK_BACK_DAYS * 86_400_000).toISOString();
  const { data, error } = await admin
    .from('package_purchases')
    .select(COLUMNS)
    .gt('amount_cents', 0)
    .or(
      [
        `and(status.eq.pending,created_at.gte.${since})`,
        `and(status.eq.pending,due_on.gte.${addDays(today, -LOOK_BACK_DAYS)},due_on.lt.${today})`,
        `and(status.eq.paid,payment_method.eq.infakt,updated_at.gte.${since})`,
      ].join(',')
    );
  if (error) throw new Error(`sales to give notice of could not be read: ${error.message}`);
  return data;
}

type Sale = Awaited<ReturnType<typeof readSales>>[number];

/** The teachers' transfer details, for the sales that have no payment link. */
async function readTransferDetails(admin: AdminClient, sales: Sale[]) {
  const { data, error } = await admin
    .from('billing_settings')
    .select('teacher_id, transfer_instructions')
    .in('teacher_id', [...new Set(sales.map((sale) => sale.teacher_id))]);
  if (error) throw new Error(`transfer details could not be read: ${error.message}`);
  return new Map(data.map((row) => [row.teacher_id, row.transfer_instructions]));
}

function receivedNotice(sale: Sale): BillingNotice {
  return {
    type: 'payment_received',
    recipientUserId: sale.teacher_id,
    purchaseId: sale.id,
    teacher_id: sale.teacher_id,
    student_id: sale.student_id,
    templateData: {
      studentName: sale.student?.full_name,
      itemName: sale.description,
      amount: formatPln(sale.amount_cents, localeOf(sale.teacher?.locale)),
    },
  };
}

/** To whoever pays. Null when Strummy knows no address: the teacher tells them in person. */
function dueNotice(sale: Sale, transfer: string | null, today: string): BillingNotice | null {
  if (!sale.payer_id || !sale.payer || !payerEmailOf(sale.payer)) return null;
  const locale = localeOf(sale.payer.locale);
  const isLate = sale.due_on !== null && sale.due_on < today;
  return {
    type: isLate ? 'payment_reminder' : 'payment_requested',
    recipientUserId: sale.payer_id,
    purchaseId: sale.id,
    teacher_id: sale.teacher_id,
    student_id: sale.student_id,
    templateData: {
      itemName: sale.description,
      amount: formatPln(sale.amount_cents, locale),
      dueDate: sale.due_on ? formatBillingDay(sale.due_on, locale) : null,
      paymentUrl: sale.payment_url,
      transferInstructions: transfer,
      ...(sale.payer_id === sale.student_id
        ? {}
        : { guardianFor: sale.student?.full_name, studentId: sale.student_id }),
    },
  };
}

export async function findPaymentNotices(admin: AdminClient, now: Date): Promise<BillingNotice[]> {
  const sales = await readSales(admin, now);
  if (sales.length === 0) return [];
  const transfers = await readTransferDetails(admin, sales);
  const today = warsawToday(now);
  return sales
    .map((sale) =>
      sale.status === 'paid'
        ? receivedNotice(sale)
        : dueNotice(sale, transfers.get(sale.teacher_id) ?? null, today)
    )
    .filter((notice) => notice !== null);
}
