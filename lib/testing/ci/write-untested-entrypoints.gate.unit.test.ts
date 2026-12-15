/**
 * @jest-environment node
 *
 * Gate `write-untested-entrypoints` (scripts/ci/gates/write-untested-entrypoints.gate.mjs),
 * run through the real runner in a throw-away git repo. An empty baseline makes
 * `added` list every item the gate finds.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

// Built at runtime so this file is not itself counted by the supabase-mock gate.
const MOCK = ['jest', 'mock'].join('.');

let fx: GateFixture;
const HELPERS = ['object-keys.mjs', 'module-imports.mjs', 'write-entrypoints.mjs'];
const found = (): string[] =>
  (JSON.parse(fx.run('--json').out) as { gates: { added: string[] }[] }).gates[0].added;

const ROUTE = 'app/api/things/route.ts';
const route = (body: string) => fx.put(ROUTE, body);
const rlsTest = (name: string, body: string) => fx.put(`app/api/things/${name}`, body);

beforeEach(() => {
  fx = createGateFixture(['write-untested-entrypoints'], HELPERS);
  fx.put(
    'scripts/ci/gates/write-untested-entrypoints.baseline.json',
    '{ "count": 0, "items": [] }\n'
  );
});

afterEach(() => fx.cleanup());

describe('check-gates write-untested-entrypoints: routes', () => {
  it('lists writing handlers of every form, never GET', () => {
    route(
      [
        'export async function GET() {}',
        'export async function POST() {}',
        'export function PUT() {}',
        'export const PATCH = withApiAuth(async () => {});',
        'async function remove() {}',
        'export { remove as DELETE };',
      ].join('\n')
    );
    expect(found()).toEqual([
      `route:${ROUTE}#DELETE`,
      `route:${ROUTE}#PATCH`,
      `route:${ROUTE}#POST`,
      `route:${ROUTE}#PUT`,
    ]);
  });

  it('ignores a handler named in a comment or a GET-only route', () => {
    route('// export async function POST() {}\nexport async function GET() {}\n');
    expect(found()).toEqual([]);
  });

  it('is covered by an rls test that imports the route', () => {
    route('export async function POST() {}\nexport async function DELETE() {}\n');
    rlsTest('route.rls.test.ts', "import { POST } from './route';\n");
    expect(found()).toEqual([]);
  });

  it('is covered through the @/ alias and a dynamic import', () => {
    route('export async function POST() {}\n');
    fx.put('app/api/other/route.ts', 'export async function PUT() {}\n');
    rlsTest(
      'a.rls.test.ts',
      "import { POST } from '@/app/api/things/route';\nconst m = await import('../other/route');\n"
    );
    expect(found()).toEqual([]);
  });

  it('is not covered by a test that mocks lib/supabase', () => {
    route('export async function POST() {}\n');
    rlsTest(
      'route.rls.test.ts',
      `import { POST } from './route';\n${MOCK}('@/lib/supabase/server', () => ({}));\n`
    );
    expect(found()).toEqual([`route:${ROUTE}#POST`]);
  });

  it('is not covered by an integration test, even without a mock of lib/supabase', () => {
    route('export async function POST() {}\n');
    rlsTest('route.integration.test.ts', "import { POST } from './route';\n");
    expect(found()).toEqual([`route:${ROUTE}#POST`]);
  });

  it('is not covered by a test that builds a stand-in client', () => {
    route('export async function POST() {}\nexport async function PUT() {}\n');
    rlsTest(
      'route.rls.test.ts',
      "import { POST } from './route';\nconst db = createMockQueryBuilder();\n"
    );
    fx.put(
      'app/api/things/other.rls.test.ts',
      "import { PUT } from './route';\nconst auth = createMockAuthContext();\n"
    );
    expect(found()).toEqual([`route:${ROUTE}#POST`, `route:${ROUTE}#PUT`]);
  });

  it('is covered by a test that imports the lib/testing/rls harness', () => {
    route('export async function POST() {}\n');
    fx.put('lib/testing/rls/index.ts', 'export const adminClient = () => ({});\n');
    rlsTest(
      'route.unit.test.ts',
      "import { adminClient } from '@/lib/testing/rls';\nimport { POST } from './route';\n"
    );
    expect(found()).toEqual([]);
  });

  it('does not count an import type', () => {
    route('export async function POST() {}\nexport async function PUT() {}\n');
    rlsTest(
      'route.rls.test.ts',
      "import type { POST } from './route';\nexport type { PUT } from './route';\n"
    );
    expect(found()).toEqual([`route:${ROUTE}#POST`, `route:${ROUTE}#PUT`]);
  });

  it('is not covered by a plain unit test', () => {
    route('export async function POST() {}\n');
    rlsTest('route.test.ts', "import { POST } from './route';\n");
    expect(found()).toEqual([`route:${ROUTE}#POST`]);
  });

  it('counts a re-export from a sibling module covered through that module', () => {
    route("export { POST } from './handlers';\nexport { remove as DELETE } from './remove';\n");
    fx.put('app/api/things/handlers.ts', 'export async function POST() {}\n');
    rlsTest('handlers.rls.test.ts', "import { POST } from './handlers';\n");
    expect(found()).toEqual([`route:${ROUTE}#DELETE`]);
  });

  it('counts a handler wrapped around an imported function through that module', () => {
    route(
      "import { create } from './create';\nimport { drop } from './drop';\nexport const POST = withApiAuth(create);\nexport const DELETE = drop;\n"
    );
    fx.put('app/api/things/create.ts', 'export const create = async () => {};\n');
    fx.put('app/api/things/drop.ts', 'export const drop = async () => {};\n');
    rlsTest('create.rls.test.ts', "import { create } from './create';\n");
    expect(found()).toEqual([`route:${ROUTE}#DELETE`]);
  });
});

describe('check-gates write-untested-entrypoints: server actions', () => {
  const ACTIONS = 'app/actions/save.ts';
  const USE = "'use server';\n";

  it("lists exported async functions and function consts of a 'use server' file", () => {
    fx.put(
      ACTIONS,
      `${USE}export type T = string;\nexport async function save() {}\nexport const drop = async () => {};\nexport const other = async function () {};\nexport const LIMIT = 3;\nasync function helper() {}\n`
    );
    expect(found()).toEqual([
      `action:${ACTIONS}#drop`,
      `action:${ACTIONS}#other`,
      `action:${ACTIONS}#save`,
    ]);
  });

  it("lists a file only when 'use server' is its first statement", () => {
    fx.put(
      'app/actions/a.ts',
      "// header\n/* more */\n'use server'\nexport async function a() {}\n"
    );
    fx.put('app/actions/b.ts', "import x from 'y';\n'use server';\nexport async function b() {}\n");
    fx.put('lib/c.ts', 'export async function c() {}\n');
    expect(found()).toEqual(['action:app/actions/a.ts#a']);
  });

  it('is covered by a real-database test that imports the module', () => {
    fx.put(ACTIONS, `${USE}export async function save() {}\n`);
    fx.put('app/actions/save.rls.test.ts', "import { save } from './save';\n");
    expect(found()).toEqual([]);
  });

  it('is covered through the alias from another folder, not by a mocked test', () => {
    fx.put(ACTIONS, `${USE}export async function save() {}\n`);
    fx.put('app/actions/other.ts', `${USE}export async function other() {}\n`);
    fx.put('lib/x/a.rls.test.ts', "import { save } from '@/app/actions/save';\n");
    fx.put(
      'lib/x/b.rls.test.ts',
      `import { other } from '@/app/actions/other';\n${MOCK}('@/lib/supabase/server');\n`
    );
    expect(found()).toEqual(['action:app/actions/other.ts#other']);
  });

  it('does not list test files or files outside app, lib and components', () => {
    fx.put('app/actions/__tests__/t.ts', `${USE}export async function t() {}\n`);
    fx.put('scripts/s.ts', `${USE}export async function s() {}\n`);
    expect(found()).toEqual([]);
  });
});

describe('check-gates write-untested-entrypoints: ratchet', () => {
  it('fails a run over the baseline and lists the new item', () => {
    fx.put(
      'scripts/ci/gates/write-untested-entrypoints.baseline.json',
      `{ "count": 1, "items": ["route:${ROUTE}#POST"] }\n`
    );
    route('export async function POST() {}\nexport async function PUT() {}\n');
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('FAIL write-untested-entrypoints: 1 -> 2');
    expect(r.out).toContain(`new: route:${ROUTE}#PUT`);
  });

  it('passes when the list shrinks', () => {
    fx.put(
      'scripts/ci/gates/write-untested-entrypoints.baseline.json',
      `{ "count": 2, "items": ["route:${ROUTE}#POST", "route:${ROUTE}#PUT"] }\n`
    );
    route('export async function POST() {}\n');
    expect(fx.run().code).toBe(0);
  });
});
