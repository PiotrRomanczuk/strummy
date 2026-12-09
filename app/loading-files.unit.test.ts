/**
 * Inventory of every route `loading.tsx`: none may hardcode "Loading" text
 * (design v2 1g — a content-shaped skeleton instead of a full-screen caption).
 */
import fs from 'fs';
import path from 'path';

function findLoadingFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : findLoadingFiles(full);
    return entry.name === 'loading.tsx' ? [full] : [];
  });
}

const files = findLoadingFiles(__dirname);

describe('app/**/loading.tsx', () => {
  it('finds the route loading files', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files.map((f) => [path.relative(__dirname, f), f]))(
    '%s has no hardcoded "Loading" text and no inline style',
    (_rel, file) => {
      const source = fs.readFileSync(file, 'utf8');
      expect(source).not.toMatch(/Loading\.\.\.|>\s*Loading\s*</);
      expect(source).not.toMatch(/style=\{/);
    }
  );
});
