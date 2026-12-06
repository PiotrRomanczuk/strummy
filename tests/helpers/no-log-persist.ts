/**
 * Import FIRST in an RLS suite that runs app code (route handlers, server
 * actions): keeps the app's logger from writing warn/error lines to
 * `system_logs` for the rest of the file. A test run has no business writing
 * the admin log table.
 *
 * Why it matters: `lib/logger/pino-backend.ts` decides at module load whether
 * to persist (`SYSTEM_LOGS_PERSIST`), and the Supabase destination flushes its
 * batch on a 5-second timer — usually after the file's tests are done. Under
 * `withApiAuth` the log context carries the caller's AUTH id, which the
 * destination writes to `system_logs.profile_id` (an FK to `profiles.id`); for
 * a fixture account the two ids differ, the insert is refused, and the
 * destination's late `console.error` makes Jest exit 1 for the whole run.
 */
process.env.SYSTEM_LOGS_PERSIST = 'off';

export {};
