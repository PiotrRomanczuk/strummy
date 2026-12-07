/**
 * @jest-environment node
 *
 * Gate `migration-rls` (scripts/ci/gates/migration-rls.gate.mjs), run through
 * the real runner in a throw-away git repo. Migrations are written above the
 * gate's cutoff (20261207000000) unless a test says otherwise.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

let fx: GateFixture;
const file = (n: number) => `supabase/migrations/2026120800000${n}_x.sql`;
const mig = (n: number, sql: string) => fx.put(file(n), sql);
const found = (): string[] =>
  (JSON.parse(fx.run('--json').out) as { gates: { added: string[] }[] }).gates[0].added;
const missing = (n: number, table: string) => [
  `${file(n)}: ${table}: no enable row level security`,
  `${file(n)}: ${table}: no policy`,
  `${file(n)}: ${table}: no revoke from anon`,
];
const complete = (t: string) =>
  `create table if not exists ${t} (id uuid primary key);\n` +
  `alter table ${t} enable row level security;\n` +
  `create policy read_all on ${t} for select to authenticated using (true);\n` +
  `revoke all on ${t} from anon;\n`;

beforeEach(() => {
  fx = createGateFixture(['migration-rls'], ['sql-scan.mjs', 'sql-clauses.mjs']);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

describe('check-gates migration-rls: what a table needs', () => {
  it('passes a table with RLS, a policy and a revoke from anon', () => {
    mig(1, complete('public.songs_x'));
    expect(fx.run().code).toBe(0);
    expect(found()).toEqual([]);
  });

  it('names the table for each missing piece', () => {
    mig(1, 'create table public.a (id int);\nalter table public.a enable row level security;\n');
    mig(2, 'create table public.b (id int);\ncreate policy p on public.b using (true);\n');
    mig(
      3,
      'create table c (id int);\nalter table c enable row level security;\ncreate policy p on c using (true);\nrevoke select on c from authenticated;\n'
    );
    expect(found()).toEqual([
      `${file(1)}: public.a: no policy`,
      `${file(1)}: public.a: no revoke from anon`,
      `${file(2)}: public.b: no enable row level security`,
      `${file(2)}: public.b: no revoke from anon`,
      `${file(3)}: public.c: no revoke from anon`,
    ]);
  });

  it('accepts a revoke listing several tables and grantees', () => {
    mig(
      1,
      `${complete('public.a').replace(/revoke.*\n/, '')}revoke all on table public.z, public.a from authenticated, anon;\n`
    );
    expect(found()).toEqual([]);
  });

  it('accepts revoke on all tables in schema public only after the table exists', () => {
    const rlsAndPolicy = (t: string) =>
      `create table public.${t} (id int);\nalter table public.${t} enable row level security;\ncreate policy p on public.${t} using (true);\n`;
    mig(1, `${rlsAndPolicy('after')}revoke all on all tables in schema public from anon;\n`);
    mig(2, `revoke all on all tables in schema public from anon;\n${rlsAndPolicy('before')}`);
    expect(found()).toEqual([`${file(2)}: public.before: no revoke from anon`]);
  });

  it('does not count a column-level revoke or revoke grant option for', () => {
    const base =
      'create table public.t (id int);\nalter table public.t enable row level security;\ncreate policy p on public.t using (true);\n';
    mig(1, `${base}revoke select (id) on public.t from anon;\n`);
    mig(2, `${base}revoke grant option for all on public.t from anon;\n`);
    expect(found()).toEqual([
      `${file(1)}: public.t: no revoke from anon`,
      `${file(2)}: public.t: no revoke from anon`,
    ]);
  });

  it('matches quoted and upper-case identifiers the way Postgres folds them', () => {
    mig(
      1,
      'CREATE TABLE IF NOT EXISTS PUBLIC."Mixed" (id int);\nALTER TABLE ONLY public."Mixed" ENABLE ROW LEVEL SECURITY;\nCREATE POLICY "Mixed read" ON "public"."Mixed" FOR SELECT USING (true);\nREVOKE ALL ON TABLE public."Mixed" FROM anon;\n'
    );
    mig(
      2,
      'CREATE TABLE Upper_Case (id int);\nalter table "upper_case" enable row level security;\ncreate policy u on public.UPPER_CASE using (true);\nrevoke all on "public".upper_case from "anon";\n'
    );
    mig(3, `${complete('public.quoted')}create table public."Quoted" (id int);\n`);
    expect(found()).toEqual(missing(3, 'public.Quoted'));
  });
});

describe('check-gates migration-rls: which tables are checked', () => {
  it('skips migrations at or below the cutoff and outside the top level', () => {
    fx.put('supabase/migrations/20261206000000_old.sql', 'create table public.old (id int);\n');
    fx.put('supabase/migrations/20261207000000_eq.sql', 'create table public.eq (id int);\n');
    fx.put(
      'supabase/migrations/rollback/20261208000009_r.sql',
      'create table public.r (id int);\n'
    );
    fx.put('supabase/migrations_archive/20261208000009_a.sql', 'create table public.a (id int);\n');
    expect(found()).toEqual([]);
  });

  it('skips other schemas, temp tables and names after SET search_path', () => {
    mig(
      1,
      'create table private.secret (id int);\ncreate table strummy_ops.x (id int);\ncreate temp table t1 (id int);\ncreate temporary table t2 (id int);\ncreate global temporary table t3 (id int);\n'
    );
    mig(
      2,
      'set search_path = private, public;\ncreate table unq (id int);\nreset search_path;\ncreate table back (id int);\n'
    );
    expect(found()).toEqual(missing(2, 'public.back'));
  });

  it('checks unlogged tables and create table as', () => {
    mig(1, 'create unlogged table public.u (id int);\n');
    mig(2, 'create table public.snap as select * from public.songs;\n');
    expect(found()).toEqual([...missing(1, 'public.u'), ...missing(2, 'public.snap')]);
  });

  it('checks partitions (partition of, or attached) for RLS and revoke, policy optional', () => {
    mig(
      1,
      "create table public.ev (id int, at date) partition by range (at);\ncreate table public.ev_26 partition of public.ev for values from ('2026-01-01') to ('2027-01-01');\ncreate table public.ev_27 (id int, at date);\nalter table only public.ev attach partition public.ev_27 for values from ('2027-01-01') to ('2028-01-01');\n"
    );
    expect(found()).toEqual(
      [
        ...missing(1, 'public.ev'),
        `${file(1)}: public.ev_26: no enable row level security`,
        `${file(1)}: public.ev_26: no revoke from anon`,
        `${file(1)}: public.ev_27: no enable row level security`,
        `${file(1)}: public.ev_27: no revoke from anon`,
      ].sort()
    );
  });

  it('passes a partition with RLS and revoke but no policy; skip-table exempts one', () => {
    mig(
      1,
      [
        'create table public.ev (id int) partition by range (id);',
        'alter table public.ev enable row level security;',
        'create policy p on public.ev for select using (true);',
        'create table public.ev_1 partition of public.ev for values from (1) to (2);',
        'alter table public.ev_1 enable row level security;',
        'create table public.ev_2 partition of public.ev for values from (2) to (3);',
        '-- rls-gate: skip-table public.ev_2 reached only through the parent',
        'revoke all on table public.ev, public.ev_1 from anon;',
      ].join('\n')
    );
    expect(found()).toEqual([]);
  });
});

describe('check-gates migration-rls: SQL that is not a command', () => {
  it('ignores create table in comments, strings and function bodies', () => {
    mig(
      1,
      [
        '-- create table public.c1 (id int);',
        '/* create table public.c2 (id int); /* nested */ create table public.c3 (id int); */',
        "select 'create table public.c4 (id int);';",
        "select E'it\\'s; create table public.c5 (id int);';",
        'create function public.f() returns void language plpgsql as $body$',
        'begin',
        '  create table public.c6 (id int);',
        'end;',
        '$body$;',
        "select $$ create table public.c7 (id int); $$, 'it''s; create table public.c8 (id int);';",
      ].join('\n')
    );
    expect(found()).toEqual([]);
  });

  it('checks a DO block body, which runs, one level deep', () => {
    mig(
      1,
      "do $$\nbegin\n  if to_regclass('public.d1') is null then\n    create table public.d1 (id int);\n  end if;\n  execute 'create table public.d3 (id int)';\nend\n$$;\n"
    );
    mig(
      2,
      'do $do$ begin\n  create table public.d2 (id int);\n  alter table public.d2 enable row level security;\n  create policy d2_read on public.d2 for select using (true);\n  revoke all on public.d2 from anon;\nend $do$;\n'
    );
    expect(found()).toEqual(missing(1, 'public.d1'));
  });
});

describe('check-gates migration-rls: opt-outs and ratchet', () => {
  it('honours a file opt-out and a table opt-out only with a reason', () => {
    mig(
      1,
      '-- rls-gate: skip seed-only lookup, read through a function\ncreate table public.f1 (id int);\n'
    );
    mig(2, '-- rls-gate: skip\ncreate table public.f2 (id int);\n');
    mig(
      3,
      '-- rls-gate: skip-table public.o1 staging copy, dropped below\ncreate table public.o1 (id int);\n-- rls-gate: skip-table o2\ncreate table public.o2 (id int);\n-- rls-gate: skip-table "O3" quoted name\ncreate table "O3" (id int);\n'
    );
    expect(found()).toEqual([...missing(2, 'public.f2'), ...missing(3, 'public.o2')]);
  });

  it('fails a run over the baseline and lists the new items', () => {
    mig(1, 'create table public.bare (id int);\n');
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('FAIL migration-rls: 0 -> 3');
    expect(r.out).toContain(`new: ${file(1)}: public.bare: no policy`);
  });
});
