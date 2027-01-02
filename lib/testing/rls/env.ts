/**
 * Env discovery for RLS-real integration tests.
 *
 * These tests require:
 *  - An explicit Supabase address (the StrummyDevelopment stack, OR a
 *    dedicated Supabase **branch** DB — never production). There is no
 *    default: on uwh, where the CI runner lives, a localhost default would be
 *    StudentProduction.
 *  - The service-role key for seeding.
 *  - The anon key for signing in as a user (RLS-real client).
 *
 * If any of these are missing we expose `isRlsTestEnvAvailable() === false`,
 * which the test harness uses to skip the suite gracefully — so contributors
 * without a local DB don't see red CI noise. CI sets `RLS_REQUIRED=1`, which
 * turns that skip into a failure (jest.global-setup.ts).
 *
 * ## Pointing the suite at a Supabase branch (Phase 0.5 / spec 11A.5)
 *
 * The RLS tests SEED and DELETE auth users, so they must target a throwaway
 * branch DB, never `zmlluqqqwrfhygvpfqka` (prod). To run them, Piotr/CI must
 * set the **dedicated** `RLS_TEST_*` env vars (preferred over the generic
 * `NEXT_PUBLIC_SUPABASE_*` so the suite can't accidentally inherit a prod URL):
 *
 *   RLS_TEST_SUPABASE_URL=https://<branch-ref>.supabase.co
 *   RLS_TEST_SERVICE_ROLE_KEY=<branch service_role key>
 *   RLS_TEST_ANON_KEY=<branch anon key>
 *
 * A hard guard below refuses to run against the known production project ref.
 */

/** Production project ref — the RLS suite must NEVER seed/delete against it. */
const PROD_PROJECT_REF = 'zmlluqqqwrfhygvpfqka';

/**
 * HARD-REFUSE guard list. The fallback chain below can silently inherit
 * whatever `NEXT_PUBLIC_SUPABASE_URL` happens to be loaded (e.g. from a prod
 * `.env`), and this suite SEEDS AND DELETES auth users — pointing it at a
 * production stack would destroy real accounts. So beyond the old cloud
 * project ref we block every known production-shaped URL:
 *
 *   - `192.168.1.75:54321`            — StudentProduction Kong on uwh
 *   - `127.0.0.1:54321`, `localhost:54321`, `[::1]:54321` — the same Kong
 *                                       seen from uwh itself, where the CI
 *                                       runner lives. On a Mac this port is
 *                                       the CLI's local stack, but the suite
 *                                       cannot tell the two hosts apart.
 *                                       (⚠️ 55321 is the DEV stack — on the LAN
 *                                       and on loopback — and stays allowed)
 *   - `strummy-db.marszal-arts.online`— Cloudflare tunnel to the prod stack
 *   - `StudentProduction`             — prod stack name, in case it appears in a URL
 *   - `strummy.online` / `strummy.vercel.app` — deployed app domains (never a
 *                                       valid Supabase target at all; covers
 *                                       `db.strummy.online` too)
 *
 * Matching ignores case. If a marker matches we THROW (not skip) so the
 * misconfiguration is loud.
 */
export const BLOCKED_URL_MARKERS: readonly string[] = [
  PROD_PROJECT_REF,
  '192.168.1.75:54321',
  '127.0.0.1:54321',
  'localhost:54321',
  '[::1]:54321',
  'strummy-db.marszal-arts.online',
  'StudentProduction',
  'strummy.online',
  'strummy.vercel.app',
];

/** Production ports behind another spelling of "this host", or the server's own names. */
const SERVER_ALIAS =
  /\/\/(?:[^/@]*@)?(?:127(?:\.\d+){3}|0\.0\.0\.0|\[::1?\]|uwh|uwo|elite):5432[12](?!\d)/;

/**
 * Throw when `url` matches a production marker. Shared by every tool that
 * seeds or deletes with a service-role key (also scripts/verify).
 */
export function assertNotProductionUrl(url: string, who = 'The RLS harness'): void {
  const normalized = url.toLowerCase();
  const blocked =
    BLOCKED_URL_MARKERS.find((marker) => normalized.includes(marker.toLowerCase())) ??
    SERVER_ALIAS.exec(normalized)?.[0];
  if (!blocked) return;
  throw new Error(
    `${who} refuses to run against production-shaped URL "${url}" ` +
      `(matched blocked marker "${blocked}"). ` +
      'Point it at the StrummyDevelopment stack (192.168.1.75:55321; RLS suites: ' +
      'RLS_TEST_SUPABASE_URL) or a throwaway Supabase branch DB instead.'
  );
}

export type RlsEnv = {
  supabaseUrl: string;
  serviceRoleKey: string;
  anonKey: string;
};

export function readRlsEnv(): RlsEnv | null {
  // No default address: an implicit http://127.0.0.1:54321 is production on uwh.
  const supabaseUrl =
    process.env.RLS_TEST_SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    '';

  const serviceRoleKey =
    process.env.RLS_TEST_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_LOCAL_SERVICE_ROLE_KEY ||
    '';

  const anonKey =
    process.env.RLS_TEST_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_LOCAL_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    '';

  if (!supabaseUrl || !serviceRoleKey || !anonKey) return null;

  // Hard safety guard: never run the destructive RLS seed against production.
  // See BLOCKED_URL_MARKERS above — matches THROW so misconfiguration is loud.
  assertNotProductionUrl(supabaseUrl);

  return { supabaseUrl, serviceRoleKey, anonKey };
}

export function isRlsTestEnvAvailable(): boolean {
  return readRlsEnv() !== null;
}

/**
 * Jest helper: `describe` when the RLS env is available, `describe.skip`
 * otherwise. Lets every RLS suite open with `describeIfRls('...', () => { ... })`.
 *
 * Decided when called, not when this module loads: setupFiles and globalSetup
 * import this module for readRlsEnv() before Jest's `describe` exists, and a
 * value captured then would be `undefined` for every suite after them.
 */
export function describeIfRls(name: string, fn: () => void): void {
  (isRlsTestEnvAvailable() ? describe : describe.skip)(name, fn);
}
