/**
 * @jest-environment node
 *
 * Gate `error-message-leak` (scripts/ci/gates/error-message-leak.gate.mjs), run
 * through the real runner in a throw-away git repo.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const BASE = 'return NextResponse.json({ error: error.message }, { status: 500 });\n';
const ACTION = (body: string) => `'use server';\n\nexport async function save() {\n  ${body}\n}\n`;
let fx: GateFixture;

beforeEach(() => {
  fx = createGateFixture(['error-message-leak'], ['object-keys.mjs']);
  fx.put('app/api/base/route.ts', BASE);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

const current = () => fx.run('--json').out;

describe('check-gates error-message-leak: counted', () => {
  it('counts error.message, err.message and e.message in NextResponse.json', () => {
    fx.put('app/api/a/route.ts', 'A(NextResponse.json({ error: err.message }));\n');
    fx.put('app/api/b/route.ts', 'B(NextResponse.json({ detail: e.message }, { status: 400 }));\n');
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 3');
    expect(r.out).toContain('new: app/api/a/route.ts#1');
    expect(r.out).toContain('new: app/api/b/route.ts#1');
  });

  it('counts errors named after the operation, such as insertError.message', () => {
    fx.put('app/api/c/route.ts', 'C(NextResponse.json({ error: insertError.message }));\n');
    fx.put('app/api/d/route.ts', 'D(NextResponse.json({ error: usersError?.message }));\n');
    fx.put('app/actions/x.ts', ACTION('return { error: dbError.message };'));
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 4');
    expect(r.out).toContain('new: app/api/c/route.ts#1');
    expect(r.out).toContain('new: app/api/d/route.ts#1');
    expect(r.out).toContain('new: app/actions/x.ts#1');
  });

  it('counts optional chaining, casts, ternaries and template strings', () => {
    fx.put(
      'app/api/a/route.ts',
      [
        'A(NextResponse.json({ error: error?.message }));',
        'B(NextResponse.json({ error: (error as Error).message }));',
        'C(NextResponse.json({ error: err instanceof Error ? err.message : "x" }));',
        'D(NextResponse.json({ error: `Failed: ${error.message}` }));',
        'E(Response.json({ error: e.message }));',
      ].join('\n')
    );
    expect(fx.run().out).toContain('1 -> 6');
  });

  it('counts a multi-line call once per call, one item per occurrence', () => {
    fx.put(
      'app/api/a/route.ts',
      'A(NextResponse.json(\n  {\n    error: "x",\n    detail: error.message,\n    hint: error.message,\n  },\n  { status: 500 }\n));\nB(NextResponse.json({ error: err.message }));\n'
    );
    const r = fx.run();
    expect(r.out).toContain('new: app/api/a/route.ts#1');
    expect(r.out).toContain('new: app/api/a/route.ts#2');
    expect(r.out).not.toContain('app/api/a/route.ts#3');
  });

  it("counts return { error: error.message } in a 'use server' file", () => {
    fx.put('app/actions/a.ts', ACTION('return { error: error.message };'));
    fx.put(
      'lib/services/b.ts',
      '"use server"\nexport const f = () => { return { success: false, error: err instanceof Error ? err.message : "x" }; };\n'
    );
    const r = fx.run();
    expect(r.out).toContain('new: app/actions/a.ts#1');
    expect(r.out).toContain('new: lib/services/b.ts#1');
  });

  it('points at the helpers in the failure message', () => {
    fx.put('app/api/a/route.ts', BASE);
    const r = fx.run();
    expect(r.out).toContain('dbErrorResponse');
    expect(r.out).toContain('apiErrorResponse');
  });
});

describe('check-gates error-message-leak: not counted', () => {
  it('ignores logging, branching on the message and fixed responses', () => {
    fx.put(
      'app/api/a/route.ts',
      [
        'logger.error("failed", error.message);',
        'if (error.message.includes("x")) return NextResponse.json({ error: "Conflict" }, { status: 409 });',
        'return NextResponse.json({ error: "Internal server error" }, { status: 500 });',
        'return NextResponse.json({ message: body.message, error: "no" });',
      ].join('\n')
    );
    fx.put('app/actions/b.ts', ACTION('return { error: "Could not save" };'));
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('ignores a message that only appears in a comment', () => {
    fx.put(
      'app/api/a/route.ts',
      '// NextResponse.json({ error: error.message })\n/* error.message */\n'
    );
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it("ignores returns outside 'use server' files and test files", () => {
    fx.put(
      'lib/services/plain.ts',
      'export const f = () => { return { error: error.message }; };\n'
    );
    fx.put('app/api/a/route.unit.test.ts', BASE);
    fx.put('app/api/a/__tests__/x.test.ts', BASE);
    fx.put('app/dashboard/page.tsx', BASE);
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });
});

describe('check-gates error-message-leak: baseline', () => {
  it('shrinks when a leak is fixed and a new one then fails', () => {
    fx.put(
      'app/api/base/route.ts',
      "return NextResponse.json({ error: 'Internal server error' });\n"
    );
    const r = fx.run();
    expect(r.code).toBe(0);
    expect(r.out).toContain('1 -> 0');
    expect(fx.run('--update-baseline').code).toBe(0);
    fx.put('app/api/base/route.ts', BASE);
    expect(fx.run().out).toContain('0 -> 1');
  });

  it('counts a second occurrence in a file that is already in the baseline', () => {
    fx.put('app/api/base/route.ts', BASE + BASE);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: app/api/base/route.ts#2');
  });
});
