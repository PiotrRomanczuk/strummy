/**
 * @jest-environment node
 *
 * Gate `tests-dir` (scripts/ci/gates/tests-dir.gate.mjs), run through the real
 * runner in a throw-away git repo.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

let fx: GateFixture;

beforeEach(() => {
  fx = createGateFixture(['tests-dir']);
  fx.put('lib/base/__tests__/old.test.ts', 'export {};\n');
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

const current = () => fx.run('--json').out;

describe('check-gates tests-dir', () => {
  it('counts a test inside __tests__/', () => {
    fx.put('lib/x/__tests__/a.test.ts', 'export {};\n');
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: lib/x/__tests__/a.test.ts');
  });

  it('does not count a colocated test', () => {
    fx.put('lib/x/a.test.ts', 'export {};\n');
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('does not count the RLS harness directory', () => {
    fx.put('lib/testing/rls/__tests__/b.rls.test.ts', 'export {};\n');
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('fails and names one more __tests__ file over the baseline', () => {
    fx.put('components/y/__tests__/Y.test.tsx', 'export {};\n');
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 2');
    expect(r.out).toContain('new: components/y/__tests__/Y.test.tsx');
  });
});
