/**
 * Import FIRST in an RLS suite that runs app code (route handlers, server
 * actions): keeps the app's logger from writing warn/error lines to
 * `system_logs` for the rest of the file. A test run has no business writing
 * the admin log table.
 *
 * Why it matters: `lib/logger/pino-backend.ts` decides at module load whether
 * to persist (`SYSTEM_LOGS_PERSIST`), and the Supabase destination flushes its
 * batch on a 5-second timer, usually after the file's tests are done and its
 * fixture profiles are gone. A late `console.error` from the destination makes
 * Jest exit 1 for the whole run.
 */
process.env.SYSTEM_LOGS_PERSIST = 'off';

export {};
