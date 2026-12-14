import {
  createInfaktClient,
  INFAKT_PRODUCTION_URL,
  type InfaktClient,
  type InfaktDeps,
} from '@/lib/invoicing';
import { createLogger } from '@/lib/logger';
import type { createAdminClient } from '@/lib/supabase/admin';

const log = createLogger('invoicing');

/** Whether Strummy can talk to inFakt, read from the environment. */
export type Invoicing =
  | { status: 'ready'; client: InfaktClient }
  /** No `INFAKT_API_KEY`: dev and CI. Nothing is ever sent to inFakt. */
  | { status: 'skipped' }
  /** A key is set but the rest is missing or wrong: sales are kept, invoices fail. */
  | { status: 'invalid'; issues: string[] };

/** What the invoice sync needs: the database (service role) and inFakt. */
export type InvoiceDeps = {
  admin: ReturnType<typeof createAdminClient>;
  invoicing: Invoicing;
  now?: () => Date;
};

type Env = Record<string, string | undefined>;

const blankToUndefined = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);

/**
 * The client configuration, one environment variable per field. Document kind
 * and VAT rate have no default on purpose: they are the accountant's decision
 * (BIL-7), so a key without them is `invalid`, never a guess.
 */
export function infaktConfigFromEnv(env: Env) {
  const reasonId = blankToUndefined(env.INFAKT_VAT_EXEMPTION_REASON_ID);
  return {
    apiKey: blankToUndefined(env.INFAKT_API_KEY),
    baseUrl: blankToUndefined(env.INFAKT_API_URL),
    documentKind: blankToUndefined(env.INFAKT_DOCUMENT_KIND),
    vatRate: blankToUndefined(env.INFAKT_VAT_RATE),
    exemptionReasonId: reasonId === undefined ? undefined : Number(reasonId),
    paymentMethod: blankToUndefined(env.INFAKT_PAYMENT_METHOD),
  };
}

/**
 * The secret inFakt signs webhooks with. Unset until the webhook is added in
 * the inFakt app; the webhook route then fails closed.
 */
export const infaktWebhookSecret = (env: Env = process.env) =>
  blankToUndefined(env.INFAKT_WEBHOOK_SECRET);

const isProductionApi = (baseUrl: string | undefined) =>
  new URL(baseUrl ?? INFAKT_PRODUCTION_URL).hostname === new URL(INFAKT_PRODUCTION_URL).hostname;

function safeIsProductionApi(baseUrl: string | undefined): boolean {
  try {
    return isProductionApi(baseUrl);
  } catch {
    return false; // an unparsable URL is reported by the config schema
  }
}

/**
 * inFakt as configured for this deployment. The production API (real
 * invoices, real accounting records) is reachable only from the production
 * deployment: a laptop or a preview with the production URL gets `invalid`.
 */
export function invoicingFromEnv(env: Env = process.env, deps: InfaktDeps = {}): Invoicing {
  const raw = infaktConfigFromEnv(env);
  const result = createInfaktClient(raw, { logger: log, ...deps });
  if (result.status === 'skipped') return { status: 'skipped' };
  if (result.status === 'invalid') return result;
  if (safeIsProductionApi(raw.baseUrl) && env.VERCEL_ENV !== 'production') {
    return {
      status: 'invalid',
      issues: ['the production inFakt API is used only by the production deployment'],
    };
  }
  return { status: 'ready', client: result.client };
}
