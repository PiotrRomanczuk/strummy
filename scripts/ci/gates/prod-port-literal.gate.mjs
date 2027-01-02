// Gate: the production ports as an address default. The Supabase CLI's default
// ports (API 54321, Postgres 54322) are also the production stack's ports on the
// host that runs it; the dev stack uses 55321/55322. A script or test that falls
// back to `127.0.0.1:54321` reaches production when it runs there. One item per
// occurrence, `<path>#<n>` (n = ordinal in the file), so the ratchet is on the
// occurrences. Comments are stripped first; strings (docstrings too) count.
import { readText, trackedFiles } from './lib.mjs';

const SCANNED = [
  /^(scripts|tests|lib|app|components|hooks|bruno|mcp|\.github\/workflows)\//,
  /^[^/.][^/]*\.(ts|mjs|js|cjs|json|sh)$/, // root-level files, dotfiles excluded
  /^supabase\/config\.toml$/,
  /(^|\/)\.env[\w.-]*\.(example|sample|template)$/, // .env.example, .env.local.example
];
const EXCLUDED = [
  /\.md$/i, // documentation (docs/, .claude/, supabase/migrations/, design-mockups/ are not scanned)
  /(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/,
  /(^|\/)database\.types\.ts$/,
];

// The guards' own unit tests feed them production addresses on purpose.
const GUARD_TESTS = [
  'lib/testing/rls/env.test.ts',
  '__tests__/architecture/cleanup-production-guard.test.ts',
  'lib/testing/ci/prod-port-literal.gate.unit.test.ts',
  'lib/testing/ci/run-bruno.unit.test.ts',
  'scripts/database/script-db-target.test.ts',
  'scripts/database/seeding/test/seed-test-user.test.ts',
];

// Files whose job is to BLOCK these addresses: the literal is the block-list.
export const ALLOW_LIST = [
  ['lib/testing/rls/env.ts', 'BLOCKED_URL_MARKERS: assertNotProductionUrl refuses these addresses'],
  [
    'tests/helpers/prod-guard.ts',
    'PRODUCTION_HOST_PORTS: isProductionUrl/assertNotProduction refuse them',
  ],
  [
    'scripts/database/prod-guard.sh',
    'require_non_production_target/refuse_on_production_host refuse the port',
  ],
];

const NUMBER = /(?<![0-9])5432[12](?![0-9])/g;
// What may stand right before the number, on its line, for it to be an address default.
const CONTEXTS = [
  String.raw`[\w.\]}-]:`, // after a host, an IP, [::1] or ${…}: localhost:5432x
  String.raw`port['"]?\s*[:=]\s*['"]?`, // port: 5432x, PORT=5432x, "port": 5432x
  String.raw`(?:=|-eq|-ne|\|\||\?\?|:-)\s*['"]?`, // assigned, compared, fallback, ${PGPORT:-…}
  String.raw`\s\?\s[^;?]*\s:\s*['"]?`, // ternary fallback: x ? y : 5432x
];
const DEFAULT_CONTEXT = new RegExp(`(?:${CONTEXTS.join('|')})$`, 'i');

const JS_LIKE = /\.(ts|tsx|js|jsx|mjs|cjs)$/;
const HASH_COMMENTS = /(\.(sh|bash|py|ya?ml|toml|service|timer)$)|((^|\/)\.env[^/]*$)/;

/** Drops comments: `//` and block comments in code, `#` comments in shell, Python, YAML, TOML, env. */
export function stripComments(file, text) {
  if (JS_LIKE.test(file)) {
    return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  }
  if (HASH_COMMENTS.test(file)) return text.replace(/(^|\s)#.*$/gm, '$1');
  return text;
}

/** Number of production-port literals in `text` that stand where an address default would. */
export function countDefaults(file, text) {
  let count = 0;
  for (const line of stripComments(file, text).split('\n')) {
    for (const match of line.matchAll(NUMBER)) {
      if (DEFAULT_CONTEXT.test(line.slice(0, match.index))) count += 1;
    }
  }
  return count;
}

const isScanned = (file) =>
  SCANNED.some((re) => re.test(file)) &&
  !EXCLUDED.some((re) => re.test(file)) &&
  !GUARD_TESTS.includes(file) &&
  !ALLOW_LIST.some(([entry]) => entry === file);

const gate = {
  id: 'prod-port-literal',
  title: 'Production ports (54321 API, 54322 Postgres) written as an address default',
  why: 'On the host that runs production these are production ports; the dev stack uses 55321/55322. Take the address from an explicit variable with no default, refuse production with the guard (assertNotProductionUrl in lib/testing/rls/env.ts, assertNotProduction in tests/helpers/prod-guard.ts, require_non_production_target in scripts/database/prod-guard.sh), and do not write host:port, `port = …`, `|| …` or `:-…` with these numbers. Block-lists that refuse the address are in ALLOW_LIST of gates/prod-port-literal.gate.mjs.',
  collect(repoRoot) {
    const items = [];
    for (const file of trackedFiles(repoRoot).filter(isScanned)) {
      const text = readText(repoRoot, file);
      if (text.includes('\0')) continue; // binary
      const count = countDefaults(file, text);
      for (let n = 1; n <= count; n += 1) items.push(`${file}#${n}`);
    }
    return items.sort();
  },
};

export default gate;
