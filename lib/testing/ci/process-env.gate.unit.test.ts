/**
 * @jest-environment node
 *
 * Gate `process-env` (scripts/ci/gates/process-env.gate.mjs), run through the
 * real runner in a throw-away git repo.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const READ = 'export const x = process.env.FOO;\n';
let fx: GateFixture;

beforeEach(() => {
  fx = createGateFixture(['process-env']);
  fx.put('lib/base/base.ts', READ);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

const current = () => fx.run('--json').out;

describe('check-gates process-env', () => {
  it('counts a plain file that reads process.env', () => {
    fx.put('lib/foo.ts', READ);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: lib/foo.ts');
  });

  it('counts bracket access and one entry per file', () => {
    fx.put('app/a/route.ts', "const a = process.env['A'];\nconst b = process.env.B;\n");
    const r = fx.run();
    expect(r.out).toContain('1 -> 2');
    expect(r.out).toContain('new: app/a/route.ts');
  });

  it('does not count allow-listed config modules', () => {
    fx.put('lib/env.ts', READ);
    fx.put('lib/config/index.ts', READ);
    fx.put('lib/supabase/config.ts', READ);
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('does not count test files, mocks or lib/testing', () => {
    fx.put('lib/foo.test.ts', READ);
    fx.put('components/x/__tests__/x.ts', READ);
    fx.put('lib/__mocks__/m.ts', READ);
    fx.put('lib/testing/rls/env.ts', READ);
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('does not count process.env that only appears in a comment', () => {
    fx.put('lib/c1.ts', '// reads process.env.FOO elsewhere\nexport const a = 1;\n');
    fx.put('lib/c2.ts', '/**\n * process.env.BAR is documented here\n */\nexport const b = 2;\n');
    fx.put('lib/c3.ts', "export const u = 'https://x.y'; // process.env.BAZ\n");
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('fails and names a file over the baseline', () => {
    fx.put('hooks/useThing.ts', READ);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 2');
    expect(r.out).toContain('new: hooks/useThing.ts');
  });
});
