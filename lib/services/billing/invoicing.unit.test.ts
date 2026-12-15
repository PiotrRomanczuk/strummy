/**
 * @jest-environment node
 */
import { INFAKT_SANDBOX_URL, type InfaktError } from '@/lib/invoicing';

import { decodeInvoiceError, encodeInvoiceError } from './invoice-error';
import { mayHaveCreatedDocument } from './invoice-issue';
import { infaktConfigFromEnv, infaktWebhookSecret, invoicingFromEnv } from './invoicing';

const sandboxEnv = {
  INFAKT_API_KEY: 'sandbox-key-not-real',
  INFAKT_API_URL: INFAKT_SANDBOX_URL,
  INFAKT_DOCUMENT_KIND: 'vat',
  INFAKT_VAT_RATE: 'zw',
  INFAKT_VAT_EXEMPTION_REASON_ID: '1',
  INFAKT_PAYMENT_METHOD: 'cash',
};

describe('invoicingFromEnv', () => {
  it('is skipped without a key, so dev and CI never call inFakt', () => {
    expect(invoicingFromEnv({})).toEqual({ status: 'skipped' });
    expect(invoicingFromEnv({ INFAKT_API_KEY: '  ' })).toEqual({ status: 'skipped' });
  });

  it('builds a sandbox client from the environment', () => {
    expect(invoicingFromEnv(sandboxEnv).status).toBe('ready');
    expect(infaktConfigFromEnv(sandboxEnv)).toMatchObject({
      documentKind: 'vat',
      vatRate: 'zw',
      exemptionReasonId: 1,
      paymentMethod: 'cash',
    });
  });

  it('does not guess the document kind or VAT rate', () => {
    const result = invoicingFromEnv({ INFAKT_API_KEY: 'k', INFAKT_API_URL: INFAKT_SANDBOX_URL });
    expect(result.status).toBe('invalid');
    expect(result.status === 'invalid' && result.issues.join()).toMatch(/documentKind|vatRate/);
  });

  it('reaches the production API only from the production deployment', () => {
    const production = { ...sandboxEnv, INFAKT_API_URL: '' }; // default = production
    expect(invoicingFromEnv({ ...production, VERCEL_ENV: 'preview' }).status).toBe('invalid');
    expect(invoicingFromEnv(production).status).toBe('invalid');
    expect(invoicingFromEnv({ ...production, VERCEL_ENV: 'production' }).status).toBe('ready');
    const legacyPath = { ...sandboxEnv, INFAKT_API_URL: 'https://api.infakt.pl/api/v3' };
    expect(invoicingFromEnv(legacyPath).status).toBe('invalid');
  });
});

describe('infaktWebhookSecret', () => {
  it('reads the secret, trimmed, and treats a blank one as missing', () => {
    expect(infaktWebhookSecret({ INFAKT_WEBHOOK_SECRET: ' s3cret\n' })).toBe('s3cret');
    expect(infaktWebhookSecret({ INFAKT_WEBHOOK_SECRET: '  ' })).toBeUndefined();
    expect(infaktWebhookSecret({})).toBeUndefined();
  });
});

describe('invoice error text', () => {
  it('round-trips a code and inFakt’s own message', () => {
    const text = encodeInvoiceError('validation', 'vat_exemption_reason: is missing');
    expect(decodeInvoiceError(text)).toEqual({
      code: 'validation',
      message: 'vat_exemption_reason: is missing',
    });
  });

  it('keeps an unknown text whole and caps the length', () => {
    expect(decodeInvoiceError('something odd')).toEqual({
      code: 'unknown',
      message: 'something odd',
    });
    expect(decodeInvoiceError(null)).toBeNull();
    expect(encodeInvoiceError('http', 'x'.repeat(600))).toHaveLength(500);
  });
});

describe('mayHaveCreatedDocument (#3741)', () => {
  const failure = (kind: InfaktError['kind'], status: number | null): InfaktError => ({
    kind,
    status,
    message: '',
    fieldErrors: {},
    isRetryable: false,
  });

  it('is true when no clear answer arrived: timeout, 5xx, unreadable success', () => {
    expect(mayHaveCreatedDocument(failure('network', null))).toBe(true);
    expect(mayHaveCreatedDocument(failure('http', 502))).toBe(true);
    expect(mayHaveCreatedDocument(failure('invalid_response', 201))).toBe(true);
  });

  it('is false for a refusal: nothing was created', () => {
    expect(mayHaveCreatedDocument(failure('validation', 422))).toBe(false);
    expect(mayHaveCreatedDocument(failure('unauthorized', 401))).toBe(false);
    expect(mayHaveCreatedDocument(failure('http', 429))).toBe(false);
  });
});
