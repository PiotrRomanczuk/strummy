/**
 * @jest-environment node
 *
 * Gate `module-boundaries` (scripts/ci/gates/), run through the real runner in a
 * throw-away git repo with a small map of its own; then the real map
 * (lib/config/module-map.mjs) checked for consistency. Rule: structure.md S12.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { MODULES as ROUTE_MODULES } from '@/lib/config/modules';
import { createGateFixture, type GateFixture } from './gate-fixture';

const HELPERS = ['module-imports.mjs', 'object-keys.mjs'];
const MAP = `export const LAYERS = ['base', 'mid', 'top'];
export const MODULES = { base: 'base', a: 'mid', b: 'mid', top: 'top' };
export const PATHS = [
  [/^lib\\/mid\\/special/, 'top'],
  [/^lib\\/(config|base)\\//, 'base'],
  [/^lib\\/mid\\/b\\//, 'b'],
  [/^lib\\/mid\\//, 'a'],
  [/^app\\//, 'top'],
];
`;
const EXPORT = 'export const v = 1;\nexport type T = number;\n';
let fx: GateFixture;

const run = () => fx.run('--gate', 'module-boundaries');

beforeEach(() => {
  fx = createGateFixture(['module-boundaries'], HELPERS);
  fx.put('lib/config/module-map.mjs', MAP);
  fx.put('lib/base/core.ts', EXPORT);
  fx.put('lib/mid/a/thing.ts', EXPORT);
  fx.put('lib/mid/b/other.ts', EXPORT);
  fx.put('lib/mid/special.ts', EXPORT);
  fx.put('app/page.tsx', EXPORT);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

describe('check-gates module-boundaries', () => {
  it('counts a run-time import from a lower layer into a higher one', () => {
    fx.put('lib/base/up.ts', "import { v } from '@/lib/mid/a/thing';\nexport const w = v;\n");
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: order: base -> a | lib/base/up.ts -> lib/mid/a/thing.ts');
  });

  it('reports a type-only import as type:, a mixed one as order:', () => {
    fx.put('lib/base/t1.ts', "import type { T } from '../mid/a/thing';\nexport type U = T;\n");
    fx.put('lib/base/t2.ts', "import { type T } from '../mid/b/other';\nexport type U = T;\n");
    fx.put('lib/base/t3.ts', "import { type T, v } from '@/app/page';\nexport const x: T = v;\n");
    const r = run();
    expect(r.out).toContain('new: type: base -> a | lib/base/t1.ts -> lib/mid/a/thing.ts');
    expect(r.out).toContain('new: type: base -> b | lib/base/t2.ts -> lib/mid/b/other.ts');
    expect(r.out).toContain('new: order: base -> top | lib/base/t3.ts -> app/page.tsx');
  });

  it('counts a re-export like an import', () => {
    fx.put('lib/base/barrel.ts', "export * from '@/lib/mid/b/other';\n");
    expect(run().out).toContain('new: order: base -> b | lib/base/barrel.ts');
  });

  it('allows imports downward and between modules of one layer', () => {
    fx.put(
      'lib/mid/a/ok.ts',
      "import { v } from '@/lib/mid/b/other';\nimport '@/lib/base/core';\n"
    );
    fx.put('lib/mid/b/ok.ts', "export { v } from '../a/thing';\n");
    fx.put('app/x/page.tsx', "import { v } from '@/lib/mid/special';\nexport default v;\n");
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('0 -> 0');
  });

  it('uses the first pattern that matches', () => {
    fx.put('lib/mid/a/use.ts', "import { v } from '@/lib/mid/special';\nexport const w = v;\n");
    expect(run().out).toContain('new: order: a -> top | lib/mid/a/use.ts -> lib/mid/special.ts');
  });

  it('reports a source file no pattern matches as unowned', () => {
    fx.put('components/new-area/Thing.tsx', EXPORT);
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: unowned: components/new-area/Thing.tsx');
  });

  it('does not read tests, mocks or lib/testing, as importers or as targets', () => {
    const up = "import { v } from '@/app/page';\n";
    fx.put('lib/base/core.test.ts', up);
    fx.put('lib/base/__tests__/x.ts', up);
    fx.put('lib/base/__mocks__/x.ts', up);
    fx.put('lib/testing/helper.ts', up);
    fx.put('app/page.spec.ts', EXPORT);
    fx.put('lib/base/uses-spec.ts', "import { v } from '@/app/page.spec';\n");
    fx.put('components/x/Y.test.tsx', up);
    expect(run().code).toBe(0);
  });
});

describe('lib/config/module-map.mjs', () => {
  const REPO = join(__dirname, '..', '..', '..');
  const script = `const m = await import(${JSON.stringify(join(REPO, 'lib/config/module-map.mjs'))});
console.log(JSON.stringify({ layers: m.LAYERS, modules: m.MODULES, owners: m.ROUTE_MODULE_OWNERS,
  ids: m.PATHS.map(([, id]) => id), patterns: m.PATHS.every(([p]) => p instanceof RegExp) }));`;
  const out = spawnSync('node', ['--input-type=module', '-e', script], { encoding: 'utf8' });
  const map = JSON.parse(out.stdout) as {
    layers: string[];
    modules: Record<string, string>;
    owners: Record<string, string>;
    ids: string[];
    patterns: boolean;
  };

  it('puts every module in a layer and every path in a module', () => {
    expect(map.patterns).toBe(true);
    Object.values(map.modules).forEach((layer) => expect(map.layers).toContain(layer));
    map.ids.forEach((id) => expect(Object.keys(map.modules)).toContain(id));
  });

  it('knows every module of the route registry (lib/config/modules.ts)', () => {
    for (const id of Object.keys(ROUTE_MODULES)) {
      const owner = id in map.modules ? id : map.owners[id];
      const layer = owner ? map.modules[owner] : undefined;
      expect({ id, layer }).toEqual({ id, layer: expect.any(String) });
    }
  });
});
