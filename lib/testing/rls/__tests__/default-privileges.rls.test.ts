/**
 * Default privileges for new objects in `public` (migration
 * `20261207120000_default_privileges_new_tables.sql`).
 *
 * A table, view or sequence that `postgres` — the role migrate-db.sh applies
 * migrations as — creates in `public` gets nothing for anon or authenticated
 * unless its migration grants it; service_role keeps its default on tables.
 * PostgREST cannot show `pg_default_acl`, and db-parity / migrations-replay
 * compare dumps taken with `--no-privileges`, so this suite is the check.
 * Entries for all schemas count too: a per-schema revoke cannot take back
 * what a global default grants.
 *
 * ## Running this suite
 * Needs RLS_TEST_DB_URL (`lib/testing/rls/catalog.ts`); it only reads. It is
 * skipped, with the reason in its title, when that is unset, or when the
 * database has no record of the migration in `strummy_ops.applied_migrations`
 * — a PR's CI runs against the shared dev database before its migration is
 * applied there, and a check of a state nobody has applied yet proves nothing.
 */

import { isMigrationApplied, querySync, readRlsDbUrl } from '../catalog';

const MIGRATION = '20261207120000';

type DefaultAclRow = { scope: string; objtype: string; grantee: string; privilege: string };

// One row per (scope, object type, grantee, privilege) that postgres's defaults hand out.
const DEFAULT_ACL_SQL = `
  select case when d.defaclnamespace = 0 then 'all schemas'
              else d.defaclnamespace::regnamespace::text end as scope,
         d.defaclobjtype::text as objtype,
         case when a.grantee = 0 then 'PUBLIC' else a.grantee::regrole::text end as grantee,
         a.privilege_type as privilege
    from pg_default_acl d
   cross join lateral aclexplode(d.defaclacl) a
   where d.defaclrole = 'postgres'::regrole
     and (d.defaclnamespace = 0 or d.defaclnamespace = 'public'::regnamespace)
     and d.defaclobjtype in ('r', 'S')`;

function skipReason(): string | null {
  if (!readRlsDbUrl()) return 'RLS_TEST_DB_URL is not set';
  if (!isMigrationApplied(MIGRATION)) {
    // The database is reachable and still skipped: say so outside the title too.
    console.warn(`default-privileges: skipped, migration ${MIGRATION} is not applied`);
    return `migration ${MIGRATION} is not applied to this database`;
  }
  return null;
}

const reason = skipReason();
const describeWhenApplied = reason ? describe.skip : describe;
const title = 'default privileges for new objects in public';

describeWhenApplied(reason ? `${title} — skipped: ${reason}` : title, () => {
  let rows: DefaultAclRow[] = [];

  beforeAll(() => {
    rows = querySync<DefaultAclRow>(DEFAULT_ACL_SQL);
  });

  const granted = (objtype: 'r' | 'S', grantee: string): string[] =>
    rows
      .filter((row) => row.objtype === objtype && row.grantee === grantee)
      .map((row) => `${row.scope}: ${row.privilege}`)
      .sort();

  // PUBLIC too: anon and authenticated would inherit it.
  const API_ROLES = ['anon', 'authenticated', 'PUBLIC'];

  it.each(API_ROLES)('gives %s nothing on new tables and views', (role) => {
    expect(granted('r', role)).toEqual([]);
  });

  it.each(API_ROLES)('gives %s nothing on new sequences', (role) => {
    expect(granted('S', role)).toEqual([]);
  });

  it('still gives service_role select, insert, update and delete on new tables', () => {
    expect(granted('r', 'service_role')).toEqual(
      expect.arrayContaining([
        'public: DELETE',
        'public: INSERT',
        'public: SELECT',
        'public: UPDATE',
      ])
    );
  });
});
