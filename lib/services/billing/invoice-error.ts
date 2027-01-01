/**
 * `package_purchases.invoice_error` holds `code: message`. The code lets the
 * screen say it in the reader's language; the message keeps inFakt's own
 * words for the cases the code alone does not explain (a 422 on a field).
 * Free of server-only imports: the teacher's tab decodes it in the browser.
 */
import type { InfaktErrorKind } from '@/lib/invoicing';

export type InvoiceErrorCode =
  /** The payer has no inFakt client yet ("Dane do faktury" not filled in). */
  | 'missing_buyer'
  /** INFAKT_* is set but incomplete or not allowed here. */
  | 'config'
  /** inFakt issued a document Strummy could not store: check it by hand, never re-issue. */
  | 'orphan_document'
  /** The create request got no clear answer (timeout, 5xx): a document may exist. Never re-issue blindly. */
  | 'unknown_document'
  | InfaktErrorKind;

const KNOWN_CODES: readonly InvoiceErrorCode[] = [
  'missing_buyer',
  'config',
  'orphan_document',
  'unknown_document',
  'unauthorized',
  'not_found',
  'validation',
  'no_bank_account',
  'network',
  'invalid_response',
  'http',
];

const MAX_LENGTH = 500;

export function encodeInvoiceError(code: InvoiceErrorCode, message: string): string {
  return `${code}: ${message}`.slice(0, MAX_LENGTH);
}

export function decodeInvoiceError(
  text: string | null
): { code: InvoiceErrorCode | 'unknown'; message: string } | null {
  if (!text) return null;
  const separator = text.indexOf(': ');
  const code = separator > 0 ? text.slice(0, separator) : '';
  if (KNOWN_CODES.includes(code as InvoiceErrorCode)) {
    return { code: code as InvoiceErrorCode, message: text.slice(separator + 2) };
  }
  return { code: 'unknown', message: text };
}
