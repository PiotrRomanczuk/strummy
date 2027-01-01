/**
 * @jest-environment node
 *
 * The production guard inventory (prod-url-consumers.ts): every file that takes
 * a database or API address for tests or scripts calls a production guard or is
 * a known, explained exception; the exceptions only shrink; and a new file that
 * reads an address fails here until it is classified. Static: reads files only.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ADDRESS_CONSUMERS,
  ADDRESS_SIGNAL,
  CONSUMER_SCOPE,
  GUARD_NAMES,
  KNOWN_UNGUARDED,
  NOT_CONSUMERS,
} from './prod-url-consumers';

const REPO = join(__dirname, '..', '..', '..');

// A pre-commit hook exports GIT_INDEX_FILE; inherited, `git ls-files` would read that index.
const cleanEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))
) as NodeJS.ProcessEnv;

/** An import or a call: `name(`, `import { name } from`, or a shell call at the start of a line. */
const GUARD_REF = new RegExp(
  GUARD_NAMES.map(
    (name) =>
      `\\b${name}\\s*\\(|import\\s[^;]*\\b${name}\\b|^[ \\t]*(?:if[ \\t]+!?[ \\t]*)?${name}\\b`
  ).join('|'),
  'm'
);

/** Drops `//` and block comments in code, `#` comments in shell and Python. */
function stripComments(file: string, text: string): string {
  if (/\.(sh|py)$/.test(file)) return text.replace(/(^|\s)#.*$/gm, '$1');
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
}

const source = (file: string) => stripComments(file, readFileSync(join(REPO, file), 'utf8'));
const referencesGuard = (file: string) => GUARD_REF.test(source(file));

/** Files in scope (tracked, or new and not ignored) whose code, comments stripped, reads an address. */
function grepConsumers(): string[] {
  const out = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    {
      cwd: REPO,
      encoding: 'utf8',
      env: cleanEnv,
      maxBuffer: 256 * 1024 * 1024,
    }
  );
  return out
    .split('\0')
    .filter((file) => CONSUMER_SCOPE.test(file) && existsSync(join(REPO, file)))
    .filter((file) => ADDRESS_SIGNAL.test(source(file)))
    .sort();
}

const unguarded = Object.keys(KNOWN_UNGUARDED);
const notConsumers = Object.keys(NOT_CONSUMERS);
let found: string[] = [];

beforeAll(() => {
  found = grepConsumers();
});

describe('production guard inventory', () => {
  it('lists existing files, each in exactly one list', () => {
    const listed = [...ADDRESS_CONSUMERS, ...notConsumers];
    expect(listed.filter((file) => !existsSync(join(REPO, file)))).toEqual([]);
    expect(ADDRESS_CONSUMERS.filter((file) => file in NOT_CONSUMERS)).toEqual([]);
    expect(unguarded.filter((file) => !ADDRESS_CONSUMERS.includes(file))).toEqual([]);
    expect(new Set(ADDRESS_CONSUMERS).size).toBe(ADDRESS_CONSUMERS.length);
  });

  it('every address consumer calls a production guard or is a known exception', () => {
    const missing = ADDRESS_CONSUMERS.filter(
      (file) => !(file in KNOWN_UNGUARDED) && !referencesGuard(file)
    );
    expect(missing).toEqual([]);
  });

  it('KNOWN_UNGUARDED only shrinks: no entry already calls a guard', () => {
    expect(unguarded.filter(referencesGuard)).toEqual([]);
  });

  it('classifies every file that reads an address (a new one must be listed)', () => {
    const known = new Set([...ADDRESS_CONSUMERS, ...notConsumers]);
    expect(found.filter((file) => !known.has(file))).toEqual([]);
  });

  it('keeps the lists exact: every listed file still reads an address', () => {
    expect([...ADDRESS_CONSUMERS, ...notConsumers].filter((f) => !found.includes(f))).toEqual([]);
  });
});

describe('guard reference matcher', () => {
  const refs = (file: string, text: string) => GUARD_REF.test(stripComments(file, text));

  it('accepts an import, a call and a shell call', () => {
    expect(refs('a.ts', "import { assertNotProduction } from './prod-guard';\n")).toBe(true);
    expect(refs('a.ts', "assertNotProductionUrl(url, 'The CLI');\n")).toBe(true);
    expect(refs('a.sh', 'require_non_production_target "$HOST" "$PORT"\n')).toBe(true);
  });

  it('ignores a mention in a comment or a longer name', () => {
    expect(refs('a.ts', '// assertNotProduction() was written for this\n')).toBe(false);
    expect(refs('a.sh', '# see refuse_on_production_host\n')).toBe(false);
    expect(refs('a.ts', 'const isProductionUrlish = 1;\n')).toBe(false);
  });
});
