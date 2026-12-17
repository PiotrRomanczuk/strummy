/**
 * @jest-environment node
 *
 * Gate `prod-port-literal` (scripts/ci/gates/prod-port-literal.gate.mjs), run
 * through the real runner in a throw-away git repo.
 */
import { createGateFixture, type GateFixture } from './gate-fixture';

const DEFAULT_URL = "const url = process.env.URL ?? 'http://127.0.0.1:54321';\n";
let fx: GateFixture;

beforeEach(() => {
  fx = createGateFixture(['prod-port-literal']);
  fx.put('scripts/base.ts', DEFAULT_URL);
  expect(fx.run('--update-baseline').code).toBe(0);
});

afterEach(() => fx.cleanup());

const current = () => fx.run('--json').out;

describe('check-gates prod-port-literal', () => {
  it('counts a default address on the API port in a script', () => {
    fx.put('scripts/x.ts', DEFAULT_URL);
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 2');
    expect(r.out).toContain('new: scripts/x.ts#1');
  });

  it('counts each occurrence: host:port on the Postgres port and PORT= in shell', () => {
    fx.put('tests/db.ts', "export const db = 'postgresql://u:p@localhost:54322/postgres';\n");
    fx.put('scripts/run.sh', 'PORT=54321\nDB_PORT=${PGPORT:-54322}\n');
    const r = fx.run();
    expect(r.code).toBe(1);
    expect(r.out).toContain('1 -> 4');
    expect(r.out).toContain('new: tests/db.ts#1');
    expect(r.out).toContain('new: scripts/run.sh#1');
    expect(r.out).toContain('new: scripts/run.sh#2');
  });

  it('counts port fallbacks: ||, ternary and a port key', () => {
    fx.put('lib/probe.ts', 'let port = u.port ? Number(u.port) : 54321;\nconst p = x || 54322;\n');
    fx.put('lib/conf.json', '{ "port": 54321 }\n');
    expect(fx.run().out).toContain('1 -> 4');
  });

  it('does not count markdown, docs or comments', () => {
    fx.put('docs/a.md', 'Run against http://127.0.0.1:54321.\n');
    fx.put('scripts/notes.md', 'localhost:54322\n');
    fx.put('lib/c1.ts', '// falls back to 127.0.0.1:54321\nexport const a = 1;\n');
    fx.put('lib/c2.ts', '/**\n * localhost:54322 is production there\n */\nexport const b = 2;\n');
    fx.put('scripts/c3.sh', '# default was localhost:54321\necho ok # PORT=54322\n');
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('does not count the allow-listed block-lists or the guard tests', () => {
    fx.put('lib/testing/rls/env.ts', "export const M = ['127.0.0.1:54321', 'localhost:54321'];\n");
    fx.put('tests/helpers/prod-guard.ts', "const P = [{ host: 'h', port: '54322' }];\n");
    fx.put('scripts/database/prod-guard.sh', '[ "$port" = 54322 ] || return 0\n');
    fx.put('lib/testing/rls/env.test.ts', "process.env.URL = 'http://localhost:54321';\n");
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('does not count longer numbers, the dev ports or a bare mention', () => {
    fx.put(
      'lib/n.ts',
      "const a = 154321;\nconst b = 543210;\nconst c = 'http://127.0.0.1:55321';\n"
    );
    fx.put('scripts/s.sh', 'PGPORT=55322\ncheck_port 54321\necho "ports 54321/54322"\n');
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });

  it('does not scan files outside its scope', () => {
    fx.put('supabase/migrations/1_x.sql', "select 'localhost:54321';\n");
    fx.put('design-mockups/a.ts', DEFAULT_URL);
    expect(fx.run().code).toBe(0);
    expect(current()).toContain('"current": 1');
  });
});
