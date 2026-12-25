/**
 * @jest-environment node
 *
 * Gate `rls-untested-objects` (scripts/ci/gates/rls-untested-objects.gate.mjs),
 * run through the real runner in a throw-away git repo. The fixture writes a
 * minimal database.types.ts (generated style: one key per line, no commas),
 * migrations and RLS suites. An empty baseline makes `added` list every item.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

let fx: GateFixture;
const HELPERS = [
  'object-keys.mjs',
  'sql-scan.mjs',
  'sql-clauses.mjs',
  'types-public.mjs',
  'migration-functions.mjs',
  'test-mentions.mjs',
];
const found = (): string[] =>
  (JSON.parse(fx.run('--json').out) as { gates: { added: string[] }[] }).gates[0].added;

const table = (name: string) => `      ${name}: {\n        Row: { id: string }\n      }\n`;
const func = (name: string) =>
  `      ${name}: {\n        Args: { p_id: string }\n        Returns: number\n      }\n`;
const types = (tables: string[], functions: string[]) =>
  [
    'export type Database = {',
    '  graphql_public: {\n    Tables: {\n      [_ in never]: never\n    }\n  }',
    `  public: {\n    Tables: {\n${tables.map(table).join('')}    }`,
    '    Views: {\n      v_x: {\n        Row: { id: string }\n      }\n    }',
    `    Functions: {\n${functions.map(func).join('')}    }`,
    '    Enums: {\n      e: "a" | "b"\n    }\n  }\n}\n',
  ].join('\n');
const create = (name: string, security: string, returns = 'integer') =>
  `create or replace function public.${name}(p_id uuid) returns ${returns} language sql ${security} as $$ select 1 $$;\n`;
const suite = (body: string) => fx.put('lib/testing/rls/__tests__/a.rls.test.ts', body);
const migration = (n: number, sql: string) =>
  fx.put(`supabase/migrations/2026010${n}000000_m.sql`, sql);
const setTypes = (tables: string[], functions: string[] = []) =>
  fx.put('database.types.ts', types(tables, functions));

beforeEach(() => {
  fx = createGateFixture(['rls-untested-objects'], HELPERS);
  fx.put('scripts/ci/gates/rls-untested-objects.baseline.json', '{ "count": 0, "items": [] }\n');
});

afterEach(() => fx.cleanup());

describe('check-gates rls-untested-objects: tables', () => {
  it('lists a table no suite mentions, not one covered by .from()', () => {
    setTypes(['songs', 'lessons']);
    suite("await client.from('lessons').select('*');\n");
    expect(found()).toEqual(['table:songs']);
  });

  it('matches whole strings only: songs does not cover user_songs', () => {
    setTypes(['songs', 'user_songs']);
    suite("await client.from('songs').select('*');\n");
    expect(found()).toEqual(['table:user_songs']);
  });

  it('ignores a mention in a comment, counts double quotes and templates', () => {
    setTypes(['a_t', 'b_t', 'c_t', 'd_t']);
    suite("// from('a_t')\n/* 'b_t' */\nawait c.from(\"c_t\");\nawait c.from(`d_t`);\n");
    expect(found()).toEqual(['table:a_t', 'table:b_t']);
  });

  it('leaves out partitions of a listed table and views', () => {
    setTypes(['audit_log', 'audit_log_2026_01', 'audit_log_default', 'other_2026_01']);
    expect(found()).toEqual(['table:audit_log', 'table:other_2026_01']);
  });

  it('counts a mention outside an RLS suite as no coverage', () => {
    setTypes(['seeded']);
    fx.put('lib/testing/rls/seed.ts', "await admin.from('seeded').insert({});\n");
    fx.put('lib/foo.test.ts', "await c.from('seeded');\n");
    expect(found()).toEqual(['table:seeded']);
  });

  it('reads a *.rls.test.tsx suite colocated outside lib/testing/rls', () => {
    setTypes(['x_t']);
    fx.put('app/x/page.rls.test.tsx', "await c.from('x_t');\n");
    expect(found()).toEqual([]);
  });
});

describe('check-gates rls-untested-objects: definer functions', () => {
  it('lists a definer function, never an invoker one', () => {
    setTypes([], ['f_def', 'f_inv']);
    migration(1, create('f_def', 'security definer') + create('f_inv', 'security invoker'));
    expect(found()).toEqual(['function:f_def']);
  });

  it('is covered by .rpc() but not by a mention in a comment', () => {
    setTypes([], ['f_def']);
    migration(1, create('f_def', 'security definer'));
    suite("// .rpc('f_def')\n");
    expect(found()).toEqual(['function:f_def']);
    suite("const { error } = await c.rpc('f_def', { p_id: id });\n");
    expect(found()).toEqual([]);
  });

  it('judges the last definition: a definer redefined as invoker is not listed', () => {
    setTypes([], ['f_late']);
    migration(1, create('f_late', 'security definer'));
    migration(2, create('f_late', 'security invoker'));
    expect(found()).toEqual([]);
  });

  it('does not list a dropped function nor one the types file lacks', () => {
    setTypes([], ['f_keep']);
    migration(
      1,
      ['f_gone', 'f_keep', 'f_notype'].map((n) => create(n, 'security definer')).join('')
    );
    migration(2, 'drop function if exists public.f_gone(uuid);\n');
    expect(found()).toEqual(['function:f_keep']);
  });

  it('lists a function dropped and created again', () => {
    setTypes([], ['f_back']);
    migration(1, create('f_back', 'security definer'));
    migration(2, `drop function public.f_back(uuid);\n${create('f_back', 'security definer')}`);
    expect(found()).toEqual(['function:f_back']);
  });

  it('skips trigger functions', () => {
    setTypes([], ['tr_f']);
    migration(1, create('tr_f', 'security definer', 'trigger'));
    expect(found()).toEqual([]);
  });

  it('ignores functions outside schema public', () => {
    setTypes([], ['f_priv']);
    migration(1, create('f_priv', 'security definer').replace('public.', 'private.'));
    expect(found()).toEqual([]);
  });
});

describe('check-gates rls-untested-objects: ratchet', () => {
  it('fails a run over the baseline and lists the new items', () => {
    setTypes(['a_t']);
    fx.put(
      'scripts/ci/gates/rls-untested-objects.baseline.json',
      '{ "count": 1, "items": ["table:a_t"] }\n'
    );
    setTypes(['a_t', 'b_t']);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('FAIL rls-untested-objects: 1 -> 2');
    expect(r.out).toContain('new: table:b_t');
  });

  it('passes when the list shrinks', () => {
    fx.put(
      'scripts/ci/gates/rls-untested-objects.baseline.json',
      '{ "count": 2, "items": ["table:a_t", "table:b_t"] }\n'
    );
    setTypes(['a_t']);
    expect(fx.run().code).toBe(0);
  });
});
