/**
 * Monthly partitions of `audit_log` (migration
 * `20261216220000_audit_log_partitions_2027.sql`): 2027 exists, a new partition
 * is closed to the API roles, and creating one for a month whose rows already
 * sit in `audit_log_default` moves them instead of failing.
 *
 * ## Running this suite
 * Needs RLS_TEST_DB_URL (`lib/testing/rls/catalog.ts`). Everything it writes is
 * in one transaction per test that is rolled back, in months far in the future,
 * so nothing stays and no real row is moved.
 */

import { Client } from 'pg';

import { readRlsDbUrl } from '../catalog';

const url = readRlsDbUrl();
const describeWithDb = url ? describe : describe.skip;

const MONTHS_2027 = Array.from(
  { length: 12 },
  (_, i) => `audit_log_2027_${String(i + 1).padStart(2, '0')}`
);

/** Partitions of audit_log with their RLS flag and what the API roles may do. */
const PARTITIONS_SQL = `
  select c.relname as name, c.relrowsecurity as rls, c.relowner::regrole::text as owner,
         pg_get_expr(c.relpartbound, c.oid) as bound,
         array(select distinct case when a.grantee = 0 then 'PUBLIC'
                                    else a.grantee::regrole::text end
                 from aclexplode(c.relacl) a
                where a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole)) as api_grantees
    from pg_inherits i
    join pg_class c on c.oid = i.inhrelid
   where i.inhparent = 'public.audit_log'::regclass and c.relname = any($1)
   order by c.relname`;

type Partition = {
  name: string;
  rls: boolean;
  owner: string;
  bound: string;
  api_grantees: string[];
};

describeWithDb(
  url ? 'audit_log partitions' : 'audit_log partitions — RLS_TEST_DB_URL unset',
  () => {
    let db: Client;

    beforeAll(async () => {
      db = new Client({ connectionString: url ?? undefined, connectionTimeoutMillis: 10_000 });
      await db.connect();
    });

    afterAll(() => db.end());

    beforeEach(async () => {
      await db.query('begin');
      // Not UTC on purpose: a month must start at 00:00 UTC for every caller.
      await db.query("set local timezone = 'Europe/Warsaw'");
    });

    afterEach(async () => {
      await db.query('rollback');
    });

    const partitions = async (names: string[]): Promise<Partition[]> =>
      (await db.query<Partition>(PARTITIONS_SQL, [names])).rows;

    const insertAt = (createdAt: string) =>
      db.query<{ partition: string }>(
        `insert into public.audit_log (entity_type, entity_id, action, changes, created_at)
       values ('song', gen_random_uuid(), 'created', '{}', $1)
       returning tableoid::regclass::text as partition`,
        [createdAt]
      );

    const countIn = async (table: string): Promise<number> =>
      (
        await db.query<{ n: number }>(
          `select count(*)::int as n from ${table} where created_at >= '2099-01-01'`
        )
      ).rows[0].n;

    it('has one closed partition for each month of 2027', async () => {
      const rows = await partitions(MONTHS_2027);

      expect(rows.map((row) => row.name)).toEqual(MONTHS_2027);
      for (const row of rows) {
        expect(row).toMatchObject({ rls: true, owner: 'postgres', api_grantees: [] });
      }
    });

    // The schema comparisons skip the monthly partitions (schema-dump.lib.sh),
    // so this is what notices row level security switched off on one of them.
    it('has row level security on every partition', async () => {
      const { rows } = await db.query<{ name: string; rls: boolean }>(
        `select c.relname as name, c.relrowsecurity as rls
           from pg_inherits i join pg_class c on c.oid = i.inhrelid
          where i.inhparent = 'public.audit_log'::regclass`
      );

      expect(rows.length).toBeGreaterThan(MONTHS_2027.length);
      expect(rows.filter((row) => !row.rls).map((row) => row.name)).toEqual([]);
    });

    it('takes a row of January 2027 out of the default partition', async () => {
      const { rows } = await insertAt('2027-01-01T00:00:00Z');
      expect(rows[0].partition).toBe('audit_log_2027_01');
    });

    it('moves the rows of that month out of the default partition, and only those', async () => {
      const inMonth = ['2099-05-01T00:00:00Z', '2099-05-31T23:59:59.999999Z'];
      const outside = ['2099-04-30T23:59:59.999999Z', '2099-06-01T00:00:00Z'];
      for (const at of [...inMonth, ...outside]) {
        expect((await insertAt(at)).rows[0].partition).toBe('audit_log_default');
      }

      await db.query('select public.create_audit_log_partition(2099, 5)');

      expect(await countIn('public.audit_log_2099_05')).toBe(inMonth.length);
      expect(await countIn('public.audit_log_default')).toBe(outside.length);
      expect((await insertAt('2099-05-15T12:00:00Z')).rows[0].partition).toBe('audit_log_2099_05');
      expect(await partitions(['audit_log_2099_05'])).toMatchObject([
        { rls: true, owner: 'postgres', api_grantees: [] },
      ]);
    });

    it('ensure_audit_partitions fills every month ahead and can run again', async () => {
      await db.query('select public.ensure_audit_partitions(30)');
      await db.query('select public.ensure_audit_partitions(30)');

      const { rows } = await db.query<{ missing: string[] }>(`
      select array(
        select to_char(m, '"audit_log_"YYYY_MM')
          from generate_series(date_trunc('month', now() at time zone 'UTC'),
                               date_trunc('month', now() at time zone 'UTC') + interval '30 months',
                               interval '1 month') m
         where to_regclass('public.' || to_char(m, '"audit_log_"YYYY_MM')) is null
      ) as missing`);
      expect(rows[0].missing).toEqual([]);
    });

    it.each(['create_audit_log_partition(integer, integer)', 'ensure_audit_partitions(integer)'])(
      'lets only service_role run %s',
      async (signature) => {
        const { rows } = await db.query(
          `select has_function_privilege('anon', $1, 'execute') as anon,
                has_function_privilege('authenticated', $1, 'execute') as authenticated,
                has_function_privilege('service_role', $1, 'execute') as service_role`,
          [`public.${signature}`]
        );
        expect(rows[0]).toEqual({ anon: false, authenticated: false, service_role: true });
      }
    );
  }
);
