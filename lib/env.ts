import { logger } from '@/lib/logger';
/**
 * Environment variable validation.
 * Import this module early (e.g., in instrumentation.ts) to catch
 * missing configuration before runtime errors occur.
 */

const requiredServerVars = ['NEXT_PUBLIC_SENTRY_DSN'] as const;

const requiredForProduction = ['CRON_SECRET'] as const;

// Optional feature flags (not required, defaults to disabled)
// STUDENT_EMAILS_ENABLED: Set to exactly 'true' to enable e-mail delivery to
//   students (lesson reminders, assignment due/overdue, digests). Unset or any
//   other value: student e-mails are downgraded to in-app notifications and
//   logged as skipped; teachers and admins still get e-mail. Nothing sets it by
//   default — it has to be set in the Production environment on Vercel once
//   real students are invited. (.env.example is gitignored; this is the doc.)
// INFAKT_*: invoices in inFakt (lib/services/billing/invoicing.ts, BIL-11).
//   Without INFAKT_API_KEY nothing is ever sent to inFakt. INFAKT_API_URL
//   defaults to production (https://api.infakt.pl/v3), which is refused outside
//   VERCEL_ENV=production; the sandbox is https://api.sandbox-infakt.pl/v3.
//   INFAKT_DOCUMENT_KIND (vat|proforma) and INFAKT_VAT_RATE have no default
//   (the accountant decides); INFAKT_VAT_EXEMPTION_REASON_ID goes with `zw`;
//   INFAKT_PAYMENT_METHOD is transfer (default) or cash (sandbox without a bank
//   account); INFAKT_WEBHOOK_SECRET signs the invoice_paid webhook. Full table:
//   docs/app-blueprint/12-billing-payments.md (BIL-11). Names only here.
// CALCOM_WEBHOOK_SECRET: the Cal.com webhook signing secret
//   (app/api/webhooks/calcom). Required for bookings to arrive: without it the
//   route answers 500 and processes nothing (fail closed). Set it in Production
//   and Preview on Vercel to the secret configured on the Cal.com webhook.
// CALCOM_TEACHER_PROFILE_ID: the profile id (uuid, a teacher or admin) every
//   Cal.com booking becomes a lesson with. Not a secret, but it differs per
//   database, so it lives in Vercel env, not here. Without it (or when it does
//   not name a teacher/admin) bookings answer 500 and Cal.com retries them.

// NEXT_PUBLIC_ENABLED_MODULES: comma-separated modules to run (`users,songs`),
//   `none` for the core only; unset = all, which is production. See
//   lib/config/modules.ts.
// NEXT_PUBLIC_AI_ENABLED: `true` switches the AI features on; anything else, or
//   unset, keeps them off (the default since 2026-12-29). See lib/config/ai.ts.

/**
 * Validate that required environment variables are set.
 * Logs warnings for missing optional vars; throws for missing required vars.
 */
export function validateEnv() {
  const missing: string[] = [];

  for (const key of requiredServerVars) {
    if (!process.env[key]) {
      missing.push(key);
    }
  }

  if (missing.length > 0) {
    logger.warn(`[env] Missing required environment variables: ${missing.join(', ')}`);
  }

  if (process.env.NODE_ENV === 'production') {
    const missingProd: string[] = [];
    for (const key of requiredForProduction) {
      if (!process.env[key]) {
        missingProd.push(key);
      }
    }
    // Any one transport will do; see lib/email/smtp-client.ts for the order.
    if (!process.env.SMTP_HOST && !process.env.RESEND_API_KEY && !process.env.GMAIL_USER) {
      missingProd.push('RESEND_API_KEY');
    }
    if (missingProd.length > 0) {
      throw new Error(
        `Missing required production environment variables: ${missingProd.join(', ')}`
      );
    }
  }
}
