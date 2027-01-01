import { shadowInviteAddress } from '@/lib/auth/shadow-email';

/** The columns `payerIdOf` needs, as a select fragment. */
export const PAYER_COLUMNS = 'id, parent_id';

/**
 * Who pays for a student's lessons and gets the invoices: the linked parent,
 * otherwise the student (owner's decision, OpenProject #2133).
 */
export const payerIdOf = (student: { id: string; parent_id: string | null }): string =>
  student.parent_id ?? student.id;

/** The address inFakt sends the invoice to; null when Strummy knows no real one. */
export const payerEmailOf = (payer: {
  is_shadow: boolean | null;
  email: string | null;
  invite_email: string | null;
}): string | null => (payer.is_shadow ? shadowInviteAddress(payer) : payer.email);
