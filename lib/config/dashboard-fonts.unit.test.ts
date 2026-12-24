import { readFileSync } from 'node:fs';
import { join } from 'node:path';

jest.mock('next/font/google', () => {
  const face = jest.fn((options: { variable: string }) => ({ variable: options.variable }));
  return { Fraunces: face, Geist: face, Geist_Mono: face };
});

import { Geist } from 'next/font/google';
import { dashboardFontVariables } from './dashboard-fonts';

/** The variable of every loader call in the module (the three loaders share one mock). */
const loaded = jest.mocked(Geist).mock.calls.map(([options]) => options?.variable);

const css = ['app/globals.css', 'app/design-tokens.css']
  .map((file) => readFileSync(join(process.cwd(), file), 'utf8'))
  .join('\n');

describe('dashboard fonts', () => {
  // CSS reports neither mistake: text whose variable nobody loads silently gets the system font,
  // and a font no stylesheet reads is still preloaded on every page (29 families, 2026-12-24).
  it('loads exactly the font variables the stylesheets read', () => {
    const declared = new Set([...css.matchAll(/^\s*(--font-[\w-]+):/gm)].map(([, name]) => name));
    const read = new Set([...css.matchAll(/var\((--font-[\w-]+)/g)].map(([, name]) => name));
    const external = [...read].filter((name) => !declared.has(name));

    expect(external.sort()).toEqual([...loaded].sort());
  });

  it('hands every loaded variable to the layout', () => {
    expect(dashboardFontVariables.split(' ')).toEqual(loaded);
  });
});
