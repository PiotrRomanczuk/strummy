/**
 * @jest-environment node
 *
 * Gate `response-data` (scripts/ci/gates/response-data.gate.mjs), run through
 * the real runner in a throw-away git repo.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const BASE = 'export const a = NextResponse.json({ data: 1 });\n';
let fx: GateFixture;

beforeEach(() => {
  fx = createGateFixture(['response-data'], ['object-keys.mjs']);
  fx.put('app/api/base/route.ts', BASE);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

const current = () => fx.run('--json').out;

describe('check-gates response-data: counted', () => {
  it('counts NextResponse.json({ data: rows })', () => {
    fx.put('app/api/a/route.ts', 'return NextResponse.json({ data: rows });\n');
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: app/api/a/route.ts#1');
  });

  it('counts shorthand { data } and Response.json', () => {
    fx.put('app/api/a/route.ts', 'return NextResponse.json({ data });\n');
    fx.put('app/api/b/route.ts', 'return Response.json({ data, ok: true });\n');
    const r = fx.run();
    expect(r.out).toContain('1 -> 3');
    expect(r.out).toContain('new: app/api/b/route.ts#1');
  });

  it('counts data as a later key, one item per occurrence', () => {
    fx.put(
      'app/api/a/route.ts',
      'A(NextResponse.json({ ok: true, data: x }));\nB(NextResponse.json({ data: y }));\n'
    );
    const r = fx.run();
    expect(r.out).toContain('new: app/api/a/route.ts#1');
    expect(r.out).toContain('new: app/api/a/route.ts#2');
  });

  it('counts a multi-line literal with the brace on the next line', () => {
    fx.put(
      'app/api/a/route.ts',
      'return NextResponse.json(\n  {\n    status: 1,\n    items: [{ id: 1 }],\n    "data": rows,\n  },\n  { status: 200 }\n);\n'
    );
    expect(fx.run().out).toContain('new: app/api/a/route.ts#1');
  });

  it("counts return { data: x } in a 'use server' file", () => {
    fx.put(
      'app/actions/save.ts',
      "'use server';\n\nexport async function save() {\n  return { data: x };\n}\n"
    );
    fx.put(
      'lib/services/act.ts',
      '"use server"\nexport const f = () => { return { ok: 1, data }; };\n'
    );
    const r = fx.run();
    expect(r.out).toContain('new: app/actions/save.ts#1');
    expect(r.out).toContain('new: lib/services/act.ts#1');
  });
});

describe('check-gates response-data: not counted', () => {
  it('ignores supabase destructuring and local variables', () => {
    fx.put(
      'app/api/a/route.ts',
      'const { data, error } = await supabase.from("t").select();\nconst { data: rows } = await q;\nconst data = 1;\nreturn NextResponse.json({ rows, error });\n'
    );
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('ignores a key nested deeper than the top level', () => {
    fx.put(
      'app/api/a/route.ts',
      'return NextResponse.json({ result: { data: 1 }, list: [{ data: 2 }] });\n'
    );
    expect(fx.run().code).toBe(0);
  });

  it('ignores comments and strings that mention data', () => {
    fx.put(
      'app/api/a/route.ts',
      '// NextResponse.json({ data: rows })\n/* NextResponse.json({ data }) */\nreturn NextResponse.json({ msg: "no { data: here" });\n'
    );
    expect(fx.run().code).toBe(0);
  });

  it('ignores test files and files outside the scanned directories', () => {
    fx.put('app/api/a/route.test.ts', BASE);
    fx.put('app/api/a/__tests__/r.ts', BASE);
    fx.put('components/x/Thing.tsx', BASE);
    fx.put('lib/services/svc.ts', BASE);
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it("ignores a lib file without 'use server' returning { data }", () => {
    fx.put('lib/services/plain.ts', 'export const f = () => { return { data: 1 }; };\n');
    fx.put('app/page.tsx', 'export const g = () => { return { data }; };\n');
    expect(fx.run().code).toBe(0);
  });

  it('ignores dataset, metadata and spreads', () => {
    fx.put(
      'app/api/a/route.ts',
      'return NextResponse.json({ dataset: 1, metadata: 2, ...data });\n'
    );
    fx.put(
      'app/actions/a.ts',
      "'use server';\nexport const f = () => { return { metadata: 1, ...data }; };\n"
    );
    expect(fx.run().code).toBe(0);
  });
});

describe('check-gates response-data: ratchet', () => {
  it('fails and names a new occurrence in an existing file', () => {
    fx.put('app/api/base/route.ts', `${BASE}${BASE}`);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 2');
    expect(r.out).toContain('new: app/api/base/route.ts#2');
  });
});
