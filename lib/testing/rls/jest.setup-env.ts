/**
 * Loads `.env.local` for the RLS suites — explicitly, because nothing else will.
 *
 * `next/jest` runs Next's `loadEnvConfig`, which deliberately skips
 * `.env.local` when `NODE_ENV=test` so that unit tests give everyone the same
 * result regardless of local configuration. That is the right default for the
 * mocked suites — and it silently defeated these ones: `readRlsEnv()` found no
 * service-role key, `describeIfRls` degraded every suite to `describe.skip`,
 * and 99 real-database tests reported green while executing nothing.
 *
 * The RLS suites are the exception the rule was not written for: local
 * credentials are precisely what they need. Safety does not depend on the
 * absence of env — it comes from `readRlsEnv`'s BLOCKED_URL_MARKERS, which
 * throws on any production-shaped URL.
 *
 * `dotenv` does not overwrite variables that are already set, so an explicit
 * `RLS_TEST_*` from CI still wins over whatever `.env.local` happens to hold.
 */
import path from 'node:path';
import { config } from 'dotenv';

import { readRlsEnv } from './env';
import { repeatAfterBadGateway } from './repeat-after-bad-gateway';

config({ path: path.resolve(process.cwd(), '.env.local'), quiet: true });

/** Null without a usable stack; a production-shaped URL: readRlsEnv throws again where it matters. */
function readStackUrl(): URL | null {
  try {
    const env = readRlsEnv();
    return env && new URL(env.supabaseUrl);
  } catch {
    return null;
  }
}

const stack = readStackUrl();

/**
 * App code under test sends mail (a completed assignment notifies the
 * teacher). It must never reach a real relay: the real credentials are
 * dropped and SMTP_HOST points at the Mailpit the Supabase CLI runs beside the
 * test stack's API (API port + 4: dev 55321 → 55325). Without a usable stack
 * SMTP is left unconfigured, so the app logs "SMTP not configured" instead.
 */
function routeMailToMailpit(): void {
  for (const key of [
    'RESEND_API_KEY',
    'GMAIL_USER',
    'GMAIL_APP_PASSWORD',
    'SMTP_USER',
    'SMTP_PASS',
  ]) {
    delete process.env[key];
  }
  delete process.env.SMTP_HOST;
  delete process.env.SMTP_PORT;
  if (!stack) return;
  process.env.SMTP_HOST = stack.hostname;
  process.env.SMTP_PORT = String(Number(stack.port || 80) + 4);
}

routeMailToMailpit();

/**
 * Sales made under test would otherwise issue invoices in whatever inFakt
 * account `.env.local` names (the sandbox on a developer's Mac). Suites that
 * exercise invoicing inject a fake inFakt client instead; the opt-in live
 * sandbox suite reads its key from `LIVE_INFAKT_SANDBOX_KEY`, which this keeps.
 */
function dropInfaktConfig(): void {
  for (const key of Object.keys(process.env)) {
    if (key.startsWith('INFAKT_')) delete process.env[key];
  }
}

dropInfaktConfig();

/** AI is off by default in the app; these suites test its features with a faked model. */
process.env.NEXT_PUBLIC_AI_ENABLED = 'true';

if (stack) globalThis.fetch = repeatAfterBadGateway(globalThis.fetch, stack);
