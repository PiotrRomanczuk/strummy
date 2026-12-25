/**
 * @jest-environment node
 *
 * Gates `admin-client-no-server-only` and `admin-client-outside-server`
 * (scripts/ci/gates/), run through the real runner in a throw-away git repo.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const HELPERS = ['admin-client.mjs', 'module-imports.mjs', 'object-keys.mjs'];
const ADMIN = "import 'server-only';\nexport function createAdminClient() { return {}; }\n";
const CALL =
  "import { createAdminClient } from '@/lib/supabase/admin';\nconst c = createAdminClient();\n";
let fx: GateFixture;

const setup = (id: string) => {
  fx = createGateFixture([id], HELPERS);
  fx.put('lib/supabase/admin.ts', ADMIN);
  expect(fx.run('--update-baseline').code).toBe(0);
};

afterEach(() => fx.cleanup());

describe('check-gates admin-client-no-server-only', () => {
  beforeEach(() => setup('admin-client-no-server-only'));

  it('counts a file that calls the admin client without server-only', () => {
    fx.put('lib/foo.ts', CALL);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: lib/foo.ts');
  });

  it('does not count server-only, route.ts or use server files', () => {
    fx.put('lib/a.ts', `import 'server-only';\n${CALL}`);
    fx.put('app/api/x/route.ts', CALL);
    fx.put('app/actions/y.ts', `// note\n'use server';\n${CALL}`);
    expect(fx.run().code).toBe(0);
  });

  it('does not count a mention in a comment or a test file', () => {
    fx.put('lib/c.ts', '// calls createAdminClient() elsewhere\nexport const a = 1;\n');
    fx.put('lib/d.test.ts', CALL);
    expect(fx.run().code).toBe(0);
  });

  it('counts the defining file when it lacks server-only', () => {
    fx.put('lib/supabase/admin.ts', 'export function createAdminClient() { return {}; }\n');
    expect(fx.run().out).toContain('new: lib/supabase/admin.ts');
  });
});

describe('check-gates admin-client-outside-server', () => {
  beforeEach(() => setup('admin-client-outside-server'));

  it('counts a component importing the admin module', () => {
    fx.put('components/Box.tsx', CALL);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: components/Box.tsx');
  });

  it('counts a page importing it, also by relative path', () => {
    fx.put('app/dashboard/page.tsx', CALL);
    fx.put('hooks/useX.ts', "import { createAdminClient } from '../lib/supabase/admin';\n");
    const r = fx.run();
    expect(r.out).toContain('new: app/dashboard/page.tsx');
    expect(r.out).toContain('new: hooks/useX.ts');
  });

  it('does not count lib, app/api, scripts or server actions', () => {
    fx.put('lib/foo.ts', CALL);
    fx.put('app/api/x/route.ts', CALL);
    fx.put('app/actions/a.ts', CALL);
    fx.put('app/s/actions.ts', CALL);
    fx.put('app/s/save.ts', `'use server';\n${CALL}`);
    expect(fx.run().code).toBe(0);
  });

  it('counts a use client file under lib/', () => {
    fx.put('lib/ui.tsx', `'use client';\n${CALL}`);
    expect(fx.run().out).toContain('new: lib/ui.tsx');
  });

  it('does not count an import that only appears in a comment', () => {
    fx.put('components/C.tsx', "// import { createAdminClient } from '@/lib/supabase/admin';\n");
    expect(fx.run().code).toBe(0);
  });
});
