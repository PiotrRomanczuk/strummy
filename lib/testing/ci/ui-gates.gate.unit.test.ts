/**
 * @jest-environment node
 *
 * UI-consistency gates (scripts/ci/gates/ui-*.gate.mjs), run through the real
 * runner in a throw-away git repo. Contract: docs/DESIGN_SYSTEM.md
 * "Component contract".
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const GATES = ['ui-raw-element', 'ui-list-table', 'ui-page-title', 'ui-inline-style'];
let fx: GateFixture;

beforeEach(() => {
  fx = createGateFixture(GATES, ['ui-scan.mjs']);
  fx.put('components/a/Base.tsx', 'export const A = () => <div />;\n');
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

describe('ui-raw-element', () => {
  it('counts each raw control on a screen and names the shadcn replacement', () => {
    fx.put(
      'components/a/Form.tsx',
      'export const F = () => (\n  <form>\n    <label>x</label>\n    <input name="a" />\n    <button\n      onClick={() => 1}\n    >go</button>\n  </form>\n);\n'
    );
    const r = fx.run('--gate', 'ui-raw-element');
    expect(r.code).toBe(1);
    expect(r.out).toContain('0 -> 3');
    expect(r.out).toContain('new: components/a/Form.tsx#3');
    expect(r.out).toContain('Button (components/ui/button)');
  });

  it('does not count components/ui, tests, hidden inputs, comments or type names', () => {
    fx.put('components/ui/button.tsx', 'export const B = (p: object) => <button {...p} />;\n');
    fx.put('components/a/X.test.tsx', 'render(<button>t</button>);\n');
    fx.put(
      'app/a/page.tsx',
      '// <button> was here\nexport default function P() {\n  const r = useRef<HTMLInputElement>(null);\n  return <input type="hidden" name="id" value={id} />;\n}\ntype T = React.ComponentProps<\'button\'>;\n'
    );
    expect(fx.run('--gate', 'ui-raw-element').code).toBe(0);
  });

  it('does not read files rendered by next/og', () => {
    fx.put('app/og/image.tsx', "import { ImageResponse } from 'next/og';\nconst x = <table />;\n");
    expect(fx.run('--gate', 'ui-raw-element').code).toBe(0);
  });
});

describe('ui-list-table', () => {
  it('flags a screen importing the shadcn table, not the DataList primitive', () => {
    const imp =
      "import { Table } from '@/components/ui/table';\nexport const L = () => <Table />;\n";
    fx.put('components/shared/DataList.Table.tsx', imp);
    expect(fx.run('--gate', 'ui-list-table').code).toBe(0);
    fx.put('components/admin/Logs.tsx', imp);
    const r = fx.run('--gate', 'ui-list-table');
    expect(r.code).toBe(1);
    expect(r.out).toContain('new: components/admin/Logs.tsx');
  });
});

describe('ui-page-title', () => {
  it('flags a raw <h1> on a signed-in screen but not in shared headers or the landing', () => {
    const h1 = 'export const H = () => <h1 className="x">T</h1>;\n';
    fx.put('components/shared/ListPageHeader.tsx', h1);
    fx.put('components/landing/Hero.tsx', h1);
    expect(fx.run('--gate', 'ui-page-title').code).toBe(0);
    fx.put('components/songs/SongsList.Heading.tsx', h1);
    expect(fx.run('--gate', 'ui-page-title').out).toContain(
      'new: components/songs/SongsList.Heading.tsx#1'
    );
  });
});

describe('ui-inline-style', () => {
  it('counts static objects and style constants, not run-time values', () => {
    fx.put(
      'components/a/S.tsx',
      [
        'const a = <div style={{ color: "red", padding: 4 }} />;',
        'const b = <div style={{ ...mono }} />;',
        'const c = <div style={S.card} />;',
        'const d = <div style={{ width: `${p}%` }} />;',
        "const e = <div style={{ '--cols': cols }} />;",
        'const f = <div style={props.style} />;',
        'const g = <div style={{ width }} />;',
      ].join('\n')
    );
    const r = fx.run('--gate', 'ui-inline-style');
    expect(r.code).toBe(1);
    expect(r.out).toContain('0 -> 3');
  });
});
