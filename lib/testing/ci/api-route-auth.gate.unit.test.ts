/**
 * @jest-environment node
 *
 * Gate `api-route-auth` (scripts/ci/gates/api-route-auth.gate.mjs), run through
 * the real runner in a throw-away git repo.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const OPEN = 'export async function GET() { return Response.json({}); }\n';
const GATED =
  'export async function GET(request: Request) {\n  return withApiAuth(request, async () => Response.json({}));\n}\n';
const CRON =
  'export async function GET(request: Request) {\n  const denied = verifyCronSecret(request);\n  if (denied) return denied;\n  return Response.json({});\n}\n';
let fx: GateFixture;

beforeEach(() => {
  fx = createGateFixture(['api-route-auth'], ['object-keys.mjs']);
  fx.put('app/api/base/route.ts', OPEN);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

const current = () => fx.run('--json').out;

describe('check-gates api-route-auth: accepted', () => {
  it('accepts withApiAuth and verifyCronSecret in the route', () => {
    fx.put('app/api/a/route.ts', GATED);
    fx.put('app/api/cron/b/route.ts', CRON);
    fx.put('app/api/c/[id]/route.tsx', GATED);
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('accepts a route listed in ALLOW_LIST', () => {
    fx.put('app/api/health/live/route.ts', OPEN);
    fx.put('app/api/webhooks/calcom/route.ts', OPEN);
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('judges a re-exporting route by the file it re-exports from', () => {
    fx.put('lib/handlers/ping.ts', GATED);
    fx.put('app/api/ping/route.ts', "export { GET } from '@/lib/handlers/ping';\n");
    fx.put('app/api/ping2/route.ts', "export { GET } from '../../../lib/handlers/ping';\n");
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });
});

describe('check-gates api-route-auth: violations', () => {
  it('fails and names a new route without a gate', () => {
    fx.put('app/api/new/route.ts', OPEN);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 2');
    expect(r.out).toContain('new: app/api/new/route.ts');
    expect(r.out).toContain('ALLOW_LIST');
  });

  it('does not count a gate that only appears in a comment or an import', () => {
    fx.put(
      'app/api/a/route.ts',
      "import { withApiAuth } from '@/lib/auth/withApiAuth';\n// withApiAuth(request, h) is planned\n" +
        OPEN
    );
    expect(fx.run().out).toContain('new: app/api/a/route.ts');
  });

  it('does not see a gate called inside a helper the route imports', () => {
    fx.put('lib/handlers/h.ts', GATED);
    fx.put(
      'app/api/a/route.ts',
      "import { run } from '@/lib/handlers/h';\nexport const GET = run;\n"
    );
    expect(fx.run().out).toContain('new: app/api/a/route.ts');
  });

  it('does not accept a re-export from an ungated file', () => {
    fx.put('lib/handlers/open.ts', OPEN);
    fx.put('app/api/a/route.ts', "export { GET } from '@/lib/handlers/open';\n");
    expect(fx.run().out).toContain('new: app/api/a/route.ts');
  });

  it('ignores files outside app/api and non-route files', () => {
    fx.put('app/dashboard/route.ts', OPEN);
    fx.put('app/api/a/helpers.ts', OPEN);
    fx.put('lib/route.ts', OPEN);
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });
});

describe('check-gates api-route-auth: baseline', () => {
  it('shrinks when a baselined route gets the gate, and --update-baseline locks it in', () => {
    fx.put('app/api/base/route.ts', GATED);
    const r = fx.run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('1 -> 0');
    expect(fx.run('--update-baseline').code).toBe(0);
    fx.put('app/api/again/route.ts', OPEN);
    expect(fx.run().out).toContain('0 -> 1');
  });

  it('refuses to raise the baseline', () => {
    fx.put('app/api/new/route.ts', OPEN);
    expect(fx.run('--update-baseline').out).toContain('not updated');
    expect(fx.run().code).toBe(1);
  });
});
