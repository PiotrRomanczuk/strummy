/**
 * The chord box draws the shape it is given and drops nothing: one dot per
 * pressed string, a ring per open one, a cross per muted one. Checked on every
 * diagram the app has, so a shape that does not fit the box is seen here.
 */

import { render, screen } from '@testing-library/react';

import { CHORD_VOICINGS } from '@/lib/music-theory/chord-voicings';
import { IntlWrapper } from '@/lib/testing/intl-test-utils';

import { ChordDiagram } from './ChordDiagram';

const draw = (props: React.ComponentProps<typeof ChordDiagram>) =>
  render(<ChordDiagram {...props} />, { wrapper: IntlWrapper }).container;

const rows = CHORD_VOICINGS.map((voicing) => [voicing.name, voicing] as const);

describe('ChordDiagram', () => {
  it.each(rows)('draws %s string by string', (_, voicing) => {
    const box = draw({ voicing });
    const texts = [...box.querySelectorAll('text')].map((node) => node.textContent);
    const pressed = voicing.frets.flatMap((fret, i) => (fret ? [String(voicing.fingers[i])] : []));
    const count = (selector: string) => box.querySelectorAll(selector).length;

    expect(count('circle[class*="fill-foreground"]')).toBe(pressed.length);
    expect(count('circle[class*="fill-none"]')).toBe(voicing.frets.filter((f) => f === 0).length);
    // A cross is two strokes, in the only group that holds lines.
    expect(count('g > line')).toBe(2 * voicing.frets.filter((f) => f === null).length);
    expect(texts.filter((text) => /^\d$/.test(text ?? ''))).toEqual(pressed);
    expect(texts.filter((text) => text?.endsWith('fr'))).toEqual(
      voicing.baseFret > 1 ? [`${voicing.baseFret}fr`] : []
    );
    expect(count('rect[rx]')).toBe(voicing.barre ? 1 : 0);
    expect(screen.getByRole('img')).toHaveAccessibleName(`${voicing.name} chord diagram`);
  });

  it('puts the low E on the left: an open G has its bass on the first string', () => {
    const voicing = CHORD_VOICINGS.find((v) => v.id === 'G-open')!;
    const dots = [...draw({ voicing }).querySelectorAll('circle[class*="fill-foreground"]')];
    const xs = dots.map((dot) => Number(dot.getAttribute('cx')));
    const ys = dots.map((dot) => Number(dot.getAttribute('cy')));
    expect(xs).toEqual([...xs].sort((a, b) => a - b));
    // Third fret, second fret, third fret.
    expect(ys[0]).toBeGreaterThan(ys[1]);
    expect(ys[2]).toBe(ys[0]);
  });

  it('gives nothing away during the quiz', () => {
    const voicing = CHORD_VOICINGS.find((v) => v.id === 'Am-open')!;
    const box = draw({ voicing, hideName: true });
    expect(box).not.toHaveTextContent('Am');
    expect(screen.getByRole('img').getAttribute('aria-label')).not.toContain('Am');
  });
});
