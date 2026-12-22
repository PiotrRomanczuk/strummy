import type { Element } from 'hast';

import { blockSource, chapterShowsScale, fretboardQuery } from './chapter-content.helpers';

const pre = (lang: string | null, text: string): Element => ({
  type: 'element',
  tagName: 'pre',
  properties: {},
  children: [
    {
      type: 'element',
      tagName: 'code',
      properties: lang ? { className: [`language-${lang}`] } : {},
      children: [{ type: 'text', value: text }],
    },
  ],
});

describe('fretboardQuery', () => {
  it('reads the board query of a ```fretboard block', () => {
    expect(fretboardQuery(pre('fretboard', '?key=C&mode=scale&scale=major&intervals=1\n'))).toBe(
      '?key=C&mode=scale&scale=major&intervals=1'
    );
    expect(fretboardQuery(pre('fretboard', '  ?key=F%23&mode=scale&scale=major  '))).toBe(
      '?key=F%23&mode=scale&scale=major'
    );
  });

  it('leaves every other code block alone', () => {
    expect(fretboardQuery(pre(null, 'e|---0---|'))).toBeNull();
    expect(fretboardQuery(pre('js', '?key=C'))).toBeNull();
    expect(fretboardQuery(undefined)).toBeNull();
  });

  it('keeps a block that is not a board query as code, so a typo stays visible', () => {
    expect(fretboardQuery(pre('fretboard', 'key=C&mode=scale'))).toBeNull();
    expect(fretboardQuery(pre('fretboard', '?key=C\n?key=D'))).toBeNull();
    expect(fretboardQuery(pre('fretboard', '?key=<script>'))).toBeNull();
  });
});

describe('chapterShowsScale', () => {
  const chapter = (q: string) => `# Rozdział\n\nTekst.\n\n\`\`\`fretboard\n${q}\n\`\`\`\n`;

  it('finds a board block that opens the scale', () => {
    expect(chapterShowsScale(chapter('?key=C&mode=scale&scale=major&intervals=1'), 'major')).toBe(
      true
    );
    expect(
      chapterShowsScale(chapter('?key=A&mode=scale&scale=natural_minor'), 'natural_minor')
    ).toBe(true);
  });

  it('matches the whole scale key, not a part of another', () => {
    expect(chapterShowsScale(chapter('?key=C&scale=pentatonic_major'), 'major')).toBe(false);
    expect(chapterShowsScale(chapter('?key=A&scale=natural_minor'), 'minor')).toBe(false);
  });

  it('ignores the scale named outside a board block', () => {
    expect(chapterShowsScale('Link: /dashboard/fretboard?scale=major', 'major')).toBe(false);
    expect(chapterShowsScale(chapter('?key=C&scale=major'), '')).toBe(false);
  });
});

describe('blockSource', () => {
  it('gives the language tag and the text of a fenced block', () => {
    expect(blockSource(pre('bars', 'I IV V\n'))).toEqual({ language: 'bars', text: 'I IV V\n' });
    expect(blockSource(pre(null, 'e|---0---|'))).toEqual({ language: null, text: 'e|---0---|' });
  });

  it('is null for a pre without code', () => {
    expect(blockSource(undefined)).toBeNull();
    expect(
      blockSource({ type: 'element', tagName: 'pre', properties: {}, children: [] })
    ).toBeNull();
  });
});
