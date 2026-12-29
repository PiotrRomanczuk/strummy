/**
 * @jest-environment node
 *
 * `tests/COVERAGE.md` names the test behind every core function. A renamed or
 * deleted spec would leave a row that promises a test nobody runs.
 */
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const ROOT = process.cwd();
const table = readFileSync(join(ROOT, 'tests/COVERAGE.md'), 'utf8')
  .split('\n')
  .filter((line) => line.startsWith('|'))
  .join('\n');

const unique = (found: RegExpMatchArray | null) => [...new Set(found ?? [])];

describe('tests/COVERAGE.md', () => {
  it('names only test files that exist', () => {
    const files = unique(table.match(/`[^`\s]+\.(?:spec|test)\.tsx?`/g)).map((f) => f.slice(1, -1));
    expect(files.length).toBeGreaterThan(80);
    const missing = files.filter(
      (file) => !existsSync(join(ROOT, file.startsWith('e2e/') ? `tests/${file}` : file))
    );
    expect(missing).toEqual([]);
  });

  it('names only flow steps that exist and are not switched off', () => {
    const dir = join(ROOT, 'tests/flows');
    const specs = readdirSync(dir)
      .filter((file) => file.endsWith('.spec.ts'))
      .map((file) => readFileSync(join(dir, file), 'utf8'))
      .join('\n');
    const steps = unique(table.match(/\bF\d{2}\.\d+[a-z]?\b/g));
    expect(steps.length).toBeGreaterThan(30);
    const missing = steps.filter((step) => !new RegExp(`\\btest\\(\\s*['"\`]${step} `).test(specs));
    expect(missing).toEqual([]);
  });

  it('leaves no function without a test or a reason', () => {
    const rows = table
      .split('\n')
      .filter((line) => !/^\|\s*(#|-)/.test(line))
      .map((line) => line.split('|').map((cell) => cell.trim()));
    const empty = rows.filter(([, , , e2e, also]) => !e2e && !also).map(([, id]) => id);
    expect(empty).toEqual([]);
  });
});
