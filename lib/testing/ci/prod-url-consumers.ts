/**
 * Inventory of the files that take a database or API address for tests and
 * scripts, checked by prod-url-guard.unit.test.ts. Each consumer either calls a
 * production guard (GUARD_NAMES) or is in KNOWN_UNGUARDED with the reason; a
 * new file that reads an address fails the test until it is listed here.
 * Adding the guard to a KNOWN_UNGUARDED file means removing its entry.
 */

/** Files the inventory covers. */
export const CONSUMER_SCOPE =
  /^(scripts|tests|lib\/testing)\/.+\.(ts|tsx|js|mjs|cjs|sh|py)$|^playwright[^/]*\.config\.ts$/;

/** Reads an address: an address variable, or the E2E service-role address resolver. */
export const ADDRESS_SIGNAL =
  /(?<![\w])[A-Z0-9_]*(?:SUPABASE[A-Z0-9_]*_URL|_DB_URL|DATABASE_URL|PGHOST_?)(?!\w)|\bserviceRoleTarget\s*\(/;

/** The production guards: importing or calling one of these counts. */
export const GUARD_NAMES = [
  'assertNotProductionUrl', // lib/testing/rls/env.ts
  'readRlsEnv', // lib/testing/rls/env.ts: resolves the address and calls assertNotProductionUrl
  'readRlsDbUrl', // lib/testing/rls/catalog.ts: reads RLS_TEST_DB_URL and calls isProductionUrl
  'assertNotProduction', // tests/helpers/prod-guard.ts
  'isProductionUrl', // tests/helpers/prod-guard.ts
  'resolveScriptDb', // scripts/database/script-db-target.ts: explicit variables + assertNotProductionUrl
  'require_non_production_target', // scripts/database/prod-guard.sh
  'refuse_on_production_host', // scripts/database/prod-guard.sh
];

export const ADDRESS_CONSUMERS: readonly string[] = [
  'lib/testing/rls/__tests__/anonymize-account.rls.test.ts',
  'lib/testing/rls/__tests__/audit-log-partitions.rls.test.ts',
  'lib/testing/rls/__tests__/calcom-webhook.rls.test.ts',
  'lib/testing/rls/__tests__/default-privileges.rls.test.ts',
  'lib/testing/rls/__tests__/google-calendar-sync.rls.test.ts',
  'lib/testing/rls/__tests__/google-calendar-webhook.rls.test.ts',
  'lib/testing/rls/anon-catalog.rls.test.ts',
  'lib/testing/rls/catalog.ts',
  'lib/testing/rls/env.ts',
  'lib/testing/rls/next-request.ts',
  'playwright.config.ts',
  'scripts/backfill/2026-05-shadow-dedup.ts',
  'scripts/backfill/2026-11-song-analyses.ts',
  'scripts/backfill/2026-11-song-analysis-sources.ts',
  'scripts/backfill/2026-11-song-segments.ts',
  'scripts/backfill/2026-11-song-suggestions.ts',
  'scripts/backfill/2026-11-song-techniques.ts',
  'scripts/backfill/2026-11-song-transcriptions.ts',
  'scripts/backfill/2026-12-song-genres-deezer.ts',
  'scripts/backfill/__tests__/shadow-dedup.integration.test.ts',
  'scripts/backfill/theory-course-import.ts',
  'scripts/ci/hosted-stack.sh',
  'scripts/ci/run-bruno.sh',
  'scripts/database/gen-types.sh',
  'scripts/database/inspect-db.ts',
  'scripts/database/local-cutover.sh',
  'scripts/database/maintenance/check-db-quality.sh',
  'scripts/database/maintenance/remove-duplicate-songs.js',
  'scripts/database/prod-guard.sh',
  'scripts/database/script-db-target.ts',
  'scripts/database/seeding/demo/seed-demo.ts',
  'scripts/database/seeding/seed-songs.ts',
  'scripts/database/seeding/test/seed-test-user.ts',
  'scripts/database/utils/export-seed-data.ts',
  'scripts/database/validate-migrations.sh',
  'scripts/import/whatsapp/seed.py',
  'scripts/setup/cloud-stack.sh',
  'scripts/testing/run-security-tests.sh',
  'scripts/verify/email.ts',
  'scripts/verify/lib/supabase-clients.ts',
  'tests/e2e/cross-role/api-auth-roles.spec.ts',
  'tests/e2e/cross-role/songs-api-roles.spec.ts',
  'tests/e2e/cross-role/rls-data-isolation.spec.ts',
  'tests/e2e/manual/kuba-onboarding.spec.ts',
  'tests/e2e/prod-cleanup.audit.ts',
  'tests/global-setup.ts',
  'tests/helpers/cleanup.ts',
  'tests/helpers/deployed-target.ts',
  'tests/helpers/mailpit.ts',
  'tests/helpers/prod-guard.ts',
  'tests/helpers/seed-ids.ts',
  'tests/helpers/sql-cleanup.ts',
  'tests/prod-global-setup.ts',
];

const BACKFILL = 'data backfill, run against production on purpose; the address has no default';
const LOCAL_DEFAULT =
  'local and --remote modes; not guarded yet; classified in the task tracker (3037)';
const SERVICE_ROLE = 'not guarded yet; classified in the task tracker (3037)';

export const KNOWN_UNGUARDED: Readonly<Record<string, string>> = {
  'playwright.config.ts':
    'reads the local address only to probe it; clients are built in tests/helpers',
  'scripts/backfill/2026-05-shadow-dedup.ts': BACKFILL,
  'scripts/backfill/2026-11-song-analyses.ts': BACKFILL,
  'scripts/backfill/2026-11-song-analysis-sources.ts': BACKFILL,
  'scripts/backfill/2026-11-song-segments.ts': BACKFILL,
  'scripts/backfill/2026-11-song-suggestions.ts': BACKFILL,
  'scripts/backfill/2026-11-song-techniques.ts': BACKFILL,
  'scripts/backfill/2026-11-song-transcriptions.ts': BACKFILL,
  'scripts/backfill/2026-12-song-genres-deezer.ts': BACKFILL,
  'scripts/backfill/theory-course-import.ts': BACKFILL,
  'scripts/backfill/__tests__/shadow-dedup.integration.test.ts':
    'opt-in integration test; not guarded yet; classified in the task tracker (3037)',
  'scripts/ci/run-bruno.sh':
    'the env is chosen by argument; not guarded yet; classified in the task tracker (3037)',
  'scripts/database/gen-types.sh':
    'read-only schema dump; without the variable it uses the dev stack',
  'scripts/database/inspect-db.ts':
    'read-only inspection; not guarded yet; classified in the task tracker (3037)',
  'scripts/database/maintenance/check-db-quality.sh':
    'read-only report; not guarded yet; classified in the task tracker (3037)',
  'scripts/database/maintenance/remove-duplicate-songs.js': SERVICE_ROLE,
  'scripts/database/seeding/demo/seed-demo.ts':
    'seeds the demo cohort, which lives on production on purpose; refuses a local address instead',
  'scripts/database/seeding/seed-songs.ts': LOCAL_DEFAULT,
  'scripts/database/utils/export-seed-data.ts':
    'reads tables to write seed files; not guarded yet; classified in the task tracker (3037)',
  'scripts/import/whatsapp/seed.py': SERVICE_ROLE,
  'scripts/testing/run-security-tests.sh':
    'requires the local address and only checks that it answers',
  'scripts/verify/email.ts':
    '--prod mode reads production on purpose; local mode reads the mail catcher',
  'tests/e2e/manual/kuba-onboarding.spec.ts':
    'manual one-off; not guarded yet; classified in the task tracker (3037)',
  'tests/e2e/prod-cleanup.audit.ts': 'production audit cleanup through the API, on purpose',
  'tests/global-setup.ts':
    'reads serviceRoleTarget() after adminClient() (tests/helpers/seed-ids.ts) checked that address',
  'tests/helpers/deployed-target.ts':
    'address of a deployed run, production on purpose; assertNotDeployedRun refuses DB writes there',
  'tests/helpers/mailpit.ts': 'derives the mail catcher from the local address; reads mail only',
};

export const NOT_CONSUMERS: Readonly<Record<string, string>> = {
  'lib/testing/ci/gen-types.unit.test.ts':
    'quotes a CLI message that names the variable; the CLI is a stub, connects to nothing',
  'lib/testing/ci/prod-url-consumers.ts':
    'this inventory: names the variables in its patterns and reasons',
  'lib/testing/jest.global-setup.ts':
    'sets a placeholder address for unit tests; connects to nothing',
  'lib/testing/rls/env.test.ts': "the guard's own unit test",
  'playwright.prod-capture.config.ts':
    'deletes the local and database address variables before a production run',
  'scripts/ci/deploy-check.sh': 'checks that the variable is set; connects to nothing',
  'scripts/database/script-db-target.test.ts':
    'feeds the resolver made-up values; connects to nothing',
  'scripts/database/seeding/test/seed-test-user.test.ts':
    'runs the script with made-up addresses and a stubbed client; connects to nothing',
  'scripts/setup/setup-env.sh': 'writes a .env.local template; connects to nothing',
  'scripts/test-stack/e2e-env.sh':
    "writes the test stack's env file; refuses one that still holds a production address",
  'scripts/verify/index.ts':
    'names the variable in its usage text; lib/supabase-clients.ts reads it',
};
