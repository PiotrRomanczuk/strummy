/**
 * The WHEN condition of a trigger has to read the same in a database and in a
 * copy restored from its dump.
 *
 * `a is distinct from b` on a citext column cannot name its operator, so
 * pg_dump writes it without one and the restored database compares the two as
 * text. db-parity rebuilds a schema from a dump and then reports drift between
 * two equal databases (2027-01-01, `tr_profiles_drop_summary_drafts`; fixed in
 * 20270101230000_summary_drafts_trigger_survives_restore.sql). The cast belongs
 * in the migration.
 *
 * Needs RLS_TEST_DB_URL (`lib/testing/rls/catalog.ts`); it only reads. What
 * that trigger does is tested in lib/testing/rls/lesson-summary-drafts.rls.test.ts.
 */
import { querySync, readRlsDbUrl } from '../catalog';

const describeWithDb = readRlsDbUrl() ? describe : describe.skip;

describeWithDb('trigger conditions (needs RLS_TEST_DB_URL)', () => {
  it('compare no citext column without a cast', () => {
    const found = querySync<{ trigger: string }>(`
      select distinct c.relname || '.' || t.tgname as trigger
        from pg_depend d
        join pg_operator o on o.oid = d.refobjid
        join pg_trigger t on t.oid = d.objid
        join pg_class c on c.oid = t.tgrelid
       where d.classid = 'pg_trigger'::regclass
         and d.refclassid = 'pg_operator'::regclass
         and 'public.citext'::regtype in (o.oprleft, o.oprright)
       order by 1`);
    expect(found).toEqual([]);
  });
});
