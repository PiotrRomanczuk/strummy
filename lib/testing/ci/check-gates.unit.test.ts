/**
 * @jest-environment node
 *
 * Runs scripts/ci/check-gates.mjs as a child process against a throw-away git
 * repo. Lives here because jest's testMatch does not cover scripts/ci.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const mockOf = (spec: string) => `jest.mock('${spec}');\n`;
let fx: GateFixture;
const put = (rel: string, body: string) => fx.put(rel, body);
const run = (...args: string[]) => fx.run(...args);

beforeEach(() => {
  fx = createGateFixture(['supabase-mock']);
  put('lib/a/a.test.ts', mockOf('@/lib/supabase/server'));
  put('lib/b/b.test.ts', "import x from 'y';\n");
  expect(run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

describe('check-gates supabase-mock', () => {
  it('passes when the count equals the baseline', () => {
    const r = run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('supabase-mock: 1 -> 1');
  });

  it('fails and names a new test file that mocks the Supabase client', () => {
    put('lib/c/new.test.tsx', mockOf('@/lib/supabase/client'));
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 2');
    expect(r.out).toContain('new: lib/c/new.test.tsx');
  });

  it('detects a relative path that resolves into lib/supabase', () => {
    put('app/x/__tests__/rel.test.ts', mockOf('../../../lib/supabase/server'));
    put('lib/services/in-lib.spec.ts', mockOf('../supabase/client'));
    const r = run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 3');
    expect(r.out).toContain('new: app/x/__tests__/rel.test.ts');
    expect(r.out).toContain('new: lib/services/in-lib.spec.ts');
  });

  it('does not count look-alike or unrelated mocks', () => {
    put('lib/d/foo.test.ts', mockOf('@/lib/supabase-foo'));
    put('lib/d/bar.test.ts', mockOf('@/lib/logger'));
    put('components/e/rel.test.ts', mockOf('../supabase/client'));
    expect(run().code).toBe(0);
  });

  it('counts one entry per file even with several mock calls', () => {
    put('lib/a/a.test.ts', mockOf('@/lib/supabase') + mockOf('@/lib/supabase/server'));
    expect(run('--json').out).toContain('"current": 1');
  });

  it('--update-baseline lowers the baseline but refuses to raise it', () => {
    put('lib/a/a.test.ts', "import x from 'y';\n");
    expect(run().out).toContain('lock it in');
    expect(run('--update-baseline').code).toBe(0);
    expect(run().out).toContain('supabase-mock: 0 -> 0');

    put('lib/f/again.test.ts', mockOf('@/lib/supabase/server'));
    const raise = run('--update-baseline');
    expect(raise.code).toBe(1);
    expect(raise.out).toContain('not updated');
    expect(run().code).toBe(1);
  });
});
