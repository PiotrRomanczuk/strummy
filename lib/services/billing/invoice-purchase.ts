import type { InvoiceDeps } from './invoicing';

/** The columns of a sale the inFakt sync reads and writes. */
export const PURCHASE_RECORD_COLUMNS =
  'id, teacher_id, student_id, payer_id, description, lesson_count, amount_cents, status, payment_method, due_on, paid_at, invoice_status, infakt_invoice_id, invoice_number, payment_url, invoice_error';

export type PurchaseRecord = {
  id: string;
  teacher_id: string;
  student_id: string;
  payer_id: string;
  description: string;
  lesson_count: number;
  amount_cents: number;
  status: string;
  payment_method: string | null;
  due_on: string | null;
  paid_at: string | null;
  invoice_status: string;
  infakt_invoice_id: string | null;
  invoice_number: string | null;
  payment_url: string | null;
  invoice_error: string | null;
};

export async function loadPurchaseRecord(
  admin: InvoiceDeps['admin'],
  purchaseId: string
): Promise<PurchaseRecord | null> {
  const { data } = await admin
    .from('package_purchases')
    .select(PURCHASE_RECORD_COLUMNS)
    .eq('id', purchaseId)
    .maybeSingle();
  return (data as PurchaseRecord | null) ?? null;
}
