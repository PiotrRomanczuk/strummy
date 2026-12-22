/**
 * What the server sends must be readable as it is: no hiding inline style and
 * no "pending" state, so the page works without JavaScript and before hydration.
 */
import type { ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';

import { LandingEnter, LandingHoverLift, LandingReveal } from '../Landing.Reveal';
import { LandingChordDiagram } from './LandingChordDiagram';
import { LandingCountUp } from './LandingCountUp';
import { LandingStaggerItem } from './LandingStagger';
import { LandingWords } from './LandingWords';

const HIDING =
  /opacity\s*:\s*0(\.0+1?)?\s*[;"]|visibility\s*:\s*hidden|display\s*:\s*none|scale\(0\)/;

const html = (node: ReactElement) =>
  renderToString(
    <NextIntlClientProvider locale="en" messages={{}}>
      {node}
    </NextIntlClientProvider>
  );

const CASES: [string, () => ReactElement, string][] = [
  ['LandingReveal', () => <LandingReveal delay={0.1}>Founder note</LandingReveal>, 'Founder note'],
  ['LandingEnter', () => <LandingEnter delay={0.15}>Hero copy</LandingEnter>, 'Hero copy'],
  [
    'LandingWords',
    () => <LandingWords parts={[{ text: 'Never ' }, { text: 'wonder', emphasis: true }]} />,
    'wonder',
  ],
  ['LandingStaggerItem', () => <LandingStaggerItem index={2}>16:00</LandingStaggerItem>, '16:00'],
  ['LandingChordDiagram', () => <LandingChordDiagram name="G" />, '<circle'],
  ['LandingCountUp', () => <LandingCountUp value={27} suffix="+" />, '27'],
];

describe('server HTML of the landing motion islands', () => {
  it.each(CASES)('%s is sent visible', (_name, node, expected) => {
    const markup = html(node());

    expect(markup).toContain(expected);
    expect(markup).not.toMatch(HIDING);
    expect(markup).not.toContain('data-reveal');
  });

  it('renders the hover lift without attributes that depend on the motion setting', () => {
    const markup = html(<LandingHoverLift>Shot</LandingHoverLift>);

    // framer-motion added tabindex on the server and dropped it on a reduced-motion client.
    expect(markup).not.toContain('tabindex');
    expect(markup).not.toContain('style=');
    const lifts = markup.match(/(?:\S*:)?(?:hover|active):\S+/g) ?? [];
    expect(lifts.length).toBeGreaterThan(0);
    for (const cls of lifts) expect(cls).toMatch(/^motion-safe:/);
  });

  it('keeps every entrance behind motion-safe, so reduced motion gets the end state', () => {
    const markup = CASES.map(([, node]) => html(node())).join('');
    const animated = markup.match(/class="[^"]*animate-\[landing-[^"]*"/g) ?? [];

    expect(animated.length).toBeGreaterThan(0);
    for (const cls of animated) expect(cls).toMatch(/motion-safe:animate-\[landing-/);
    expect(markup).not.toMatch(/(?<!motion-safe:)animate-\[landing-(enter|pop|underline)/);
  });
});
