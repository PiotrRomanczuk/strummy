/**
 * Inventory of every `error.tsx` under `app/`: each one must be a thin file
 * that renders the shared `RouteError` (one look for the error state, design
 * v2 1h) and must not carry user-facing text of its own.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const APP_DIR = join(process.cwd(), 'app');

function findErrorFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return findErrorFiles(path);
    return name === 'error.tsx' ? [path] : [];
  });
}

const files = findErrorFiles(APP_DIR);

describe('app/**/error.tsx', () => {
  it('finds the root and the dashboard error files', () => {
    expect(files.length).toBeGreaterThanOrEqual(18);
    expect(files).toContain(join(APP_DIR, 'error.tsx'));
    expect(files).toContain(join(APP_DIR, 'dashboard', 'error.tsx'));
  });

  it.each(files.map((f) => [f.slice(process.cwd().length + 1), f]))(
    '%s renders RouteError with no hard-coded text',
    (_label, file) => {
      const source = readFileSync(file, 'utf8');

      expect(source).toContain("from '@/components/shared/RouteError'");
      expect(source).toMatch(/<RouteError\b/);
      expect(source).not.toMatch(/\bstyle=\{/);
      // Text nodes between tags, e.g. <h2>Something went wrong</h2>.
      expect(source).not.toMatch(/>\s*[A-Za-ząćęłńóśźż][^<>{}]*</);
    }
  );
});
