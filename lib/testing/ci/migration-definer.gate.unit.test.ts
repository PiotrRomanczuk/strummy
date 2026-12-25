/**
 * @jest-environment node
 *
 * Gate `migration-definer` (scripts/ci/gates/migration-definer.gate.mjs), run
 * through the real runner in a throw-away git repo. Migrations are written above
 * the gate's cutoff (20261207000000) unless a test says otherwise.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

let fx: GateFixture;
const file = (n: number) => `supabase/migrations/2026120800000${n}_x.sql`;
const mig = (n: number, sql: string) => fx.put(file(n), sql);
const found = (): string[] =>
  (JSON.parse(fx.run('--json').out) as { gates: { added: string[] }[] }).gates[0].added;
const item = (n: number, fn: string, missing: string) => `${file(n)}: ${fn}: ${missing}`;

/** A definer function; `attrs` replaces the default `set search_path = public`. */
const definer = (name: string, attrs = 'set search_path = public', returns = 'integer') =>
  `create or replace function ${name}(p_id uuid)\nreturns ${returns}\nlanguage plpgsql\nsecurity definer\n${attrs}\nas $$\nbegin\n  return 1;\nend;\n$$;\n`;
const revokes = (name: string) => `revoke all on function ${name}(uuid) from public, anon;\n`;

beforeEach(() => {
  fx = createGateFixture(['migration-definer'], ['sql-scan.mjs', 'sql-clauses.mjs']);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

describe('check-gates migration-definer: what a definer function needs', () => {
  it('passes a definer with search_path and revokes from public and anon', () => {
    mig(1, definer('public.f') + revokes('public.f'));
    mig(
      2,
      `${definer('g')}revoke execute on function public.g from public;\nrevoke execute on routine g(uuid) from anon, authenticated;\n`
    );
    expect(fx.run().code).toBe(0);
    expect(found()).toEqual([]);
  });

  it('reports a missing search_path, also when it is only set by alter function', () => {
    mig(1, definer('public.f', '') + revokes('public.f'));
    mig(
      2,
      `${definer('public.g', 'stable')}${revokes('public.g')}alter function public.g(uuid) set search_path = public;\n`
    );
    expect(found()).toEqual([
      item(1, 'public.f', 'no search_path in definition'),
      item(2, 'public.g', 'no search_path in definition'),
    ]);
  });

  it('reports a missing revoke from public and from anon separately', () => {
    mig(1, `${definer('public.f')}revoke all on function public.f(uuid) from anon;\n`);
    mig(
      2,
      `${definer('public.g')}revoke all on function public.g(uuid) from public;\ngrant execute on function public.g(uuid) to anon;\n`
    );
    mig(
      3,
      `${definer('public.h')}revoke grant option for execute on function public.h(uuid) from public, anon;\n`
    );
    expect(found()).toEqual([
      item(1, 'public.f', 'no revoke from public'),
      item(2, 'public.g', 'no revoke from anon'),
      item(3, 'public.h', 'no revoke from anon'),
      item(3, 'public.h', 'no revoke from public'),
    ]);
  });

  it('accepts revoke on all functions in the schema only after the definition', () => {
    mig(
      1,
      `${definer('public.f')}revoke all on all functions in schema public from public, anon;\n`
    );
    mig(
      2,
      `revoke all on all functions in schema public from public, anon;\n${definer('public.g')}`
    );
    mig(
      3,
      `${definer('private.h')}revoke all on all functions in schema public from public, anon;\n`
    );
    expect(found()).toEqual([
      item(2, 'public.g', 'no revoke from anon'),
      item(2, 'public.g', 'no revoke from public'),
      item(3, 'private.h', 'no revoke from anon'),
      item(3, 'private.h', 'no revoke from public'),
    ]);
  });

  it('checks a trigger function for search_path only', () => {
    mig(1, definer('public.tr_ok', 'set search_path = public', 'trigger'));
    mig(2, definer('public.tr_bad', '', 'trigger'));
    expect(found()).toEqual([item(2, 'public.tr_bad', 'no search_path in definition')]);
  });
});

describe('check-gates migration-definer: which definition counts', () => {
  it('judges the last definition of a name in the file', () => {
    const invoker =
      'create or replace function public.f(p_id uuid) returns integer language sql security invoker as $$ select 1 $$;\n';
    mig(1, invoker + definer('public.f', ''));
    mig(2, definer('public.g', '') + invoker.replace('public.f', 'public.g'));
    expect(found()).toEqual([
      item(1, 'public.f', 'no revoke from anon'),
      item(1, 'public.f', 'no revoke from public'),
      item(1, 'public.f', 'no search_path in definition'),
    ]);
  });

  it('tells overloads apart by name only: a revoke on one signature counts for all', () => {
    const other = definer('public.f').replace('(p_id uuid)', '(p_name text)');
    mig(
      1,
      `${definer('public.f')}${other}revoke all on function public.f(uuid) from public, anon;\n`
    );
    expect(found()).toEqual([]);
  });

  it('does not check invoker or unspecified functions', () => {
    mig(
      1,
      'create function public.plain() returns int language sql as $$ select 1 $$;\ncreate function public.inv() returns int language sql security invoker as $$ select 1 $$;\n'
    );
    expect(found()).toEqual([]);
  });

  it('ignores security definer in a body, a comment or a string', () => {
    mig(
      1,
      [
        '-- create function public.c1() returns int security definer as $$ select 1 $$;',
        "comment on function public.c2() is 'security definer';",
        'create function public.c3() returns int language plpgsql',
        '/* security definer */ security invoker',
        'as $body$',
        'begin',
        '  -- security definer',
        "  perform 'security definer';",
        '  return 1;',
        'end;',
        '$body$;',
      ].join('\n')
    );
    mig(
      2,
      definer('public.d', '').replace('return 1;', 'set search_path = public;\n  return 1;') +
        revokes('public.d')
    );
    expect(found()).toEqual([item(2, 'public.d', 'no search_path in definition')]);
  });

  it('checks a function defined in a DO block and skips old migrations', () => {
    mig(
      1,
      `do $do$ begin\n  if true then\n    create function public.in_do() returns int language sql security definer as $f$ select 1 $f$;\n  end if;\nend $do$;\n`
    );
    fx.put('supabase/migrations/20261206000000_old.sql', definer('public.old', ''));
    fx.put('supabase/migrations/20261207000000_eq.sql', definer('public.eq', ''));
    expect(found()).toEqual([
      item(1, 'public.in_do', 'no revoke from anon'),
      item(1, 'public.in_do', 'no revoke from public'),
      item(1, 'public.in_do', 'no search_path in definition'),
    ]);
  });
});

describe('check-gates migration-definer: opt-outs and ratchet', () => {
  it('honours a file opt-out and a function opt-out only with a reason', () => {
    mig(
      1,
      `-- definer-gate: skip one-off backfill, dropped at the end\n${definer('public.a', '')}`
    );
    mig(
      2,
      `-- definer-gate: skip\n${definer('public.b')}${revokes('public.b').replace(', anon', '')}`
    );
    mig(
      3,
      `-- definer-gate: skip-function public.c anon books a lesson through it\n${definer('public.c')}revoke all on function public.c(uuid) from public;\n-- definer-gate: skip-function d\n${definer('public.d')}revoke all on function public.d(uuid) from public;\n`
    );
    expect(found()).toEqual([
      item(2, 'public.b', 'no revoke from anon'),
      item(3, 'public.d', 'no revoke from anon'),
    ]);
  });

  it('fails a run over the baseline and lists the new items', () => {
    mig(1, definer('public.bare', ''));
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('FAIL migration-definer: 0 -> 3');
    expect(r.out).toContain(`new: ${item(1, 'public.bare', 'no search_path in definition')}`);
  });
});
