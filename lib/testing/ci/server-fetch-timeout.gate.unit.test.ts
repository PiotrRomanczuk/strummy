/**
 * @jest-environment node
 *
 * Gate `server-fetch-timeout` (scripts/ci/gates/server-fetch-timeout.gate.mjs),
 * run through the real runner in a throw-away git repo.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const BARE = "await fetch('https://example.test');\n";
let fx: GateFixture;

beforeEach(() => {
  fx = createGateFixture(['server-fetch-timeout'], ['object-keys.mjs']);
  fx.put('lib/base.ts', BARE);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

describe('check-gates server-fetch-timeout', () => {
  it('fails on a new bare fetch in lib, an API route and a server action', () => {
    fx.put('lib/a.ts', BARE);
    fx.put('app/api/b/route.ts', "await globalThis.fetch(url, { method: 'POST' });\n");
    fx.put('app/actions/c.ts', `'use server';\n${BARE}`);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 4');
    expect(r.out).toContain('new: app/actions/c.ts#1');
  });

  it('accepts a signal in the call and the shared helper', () => {
    fx.put('lib/a.ts', 'await fetch(url, { signal: AbortSignal.timeout(5000) });\n');
    fx.put('lib/b.ts', 'await fetch(url, {\n  method: "POST",\n  signal,\n});\n');
    fx.put('lib/c.ts', 'await fetchWithTimeout(url);\n');
    expect(fx.run().code).toBe(0);
  });

  it('skips client files, tests, comments, strings of other names and the allow list', () => {
    fx.put('lib/client.ts', `'use client';\n${BARE}`);
    fx.put('app/dashboard/page.tsx', BARE);
    fx.put('lib/a.test.ts', BARE);
    fx.put('lib/api-client.ts', BARE);
    fx.put('lib/b.ts', `// ${BARE}await client.fetch(url);\nawait refetch();\n`);
    fx.put('lib/d.ts', 'class A {\n  async fetch(id: string) {}\n}\n');
    expect(fx.run().code).toBe(0);
  });
});
