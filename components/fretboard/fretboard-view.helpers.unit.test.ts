import { FretboardPresetSchema } from '@/schemas/FretboardPresetSchema';

import {
  DEFAULT_VIEW,
  parseViewFromSearch,
  withView,
  type FretView,
} from './fretboard-view.helpers';

const BASE = '?key=A&mode=scale&scale=major';

describe('fretboard view in the link', () => {
  it('adds nothing for the default view, so old links stay as they were', () => {
    expect(withView(BASE, DEFAULT_VIEW)).toBe(BASE);
    expect(parseViewFromSearch(BASE)).toEqual(DEFAULT_VIEW);
  });

  it('round-trips every switch and choice', () => {
    const view: FretView = {
      showIntervals: true,
      hideNonScale: true,
      highlightRoot: false,
      positionOnly: true,
      flats: true,
      naming: 'pl',
    };
    const query = withView(BASE, view);
    expect(query).toBe(`${BASE}&intervals=1&only=1&noroot=1&position=1&acc=flat&names=h`);
    expect(parseViewFromSearch(query)).toEqual(view);
  });

  it('keeps a hand-picked sharp and B naming apart from "automatic"', () => {
    const view = { ...DEFAULT_VIEW, flats: false, naming: 'en' as const };
    expect(parseViewFromSearch(withView(BASE, view))).toEqual(view);
  });

  it('ignores values it does not know', () => {
    expect(parseViewFromSearch('?intervals=yes&acc=double&names=x')).toEqual(DEFAULT_VIEW);
    expect(parseViewFromSearch('?acc=constructor&names=constructor')).toEqual(DEFAULT_VIEW);
  });

  it('fits a saved preset', () => {
    const query = withView('?key=A%23&mode=scale&scale=harmonic_minor&caged=E&style=classic', {
      showIntervals: true,
      hideNonScale: true,
      highlightRoot: false,
      positionOnly: true,
      flats: false,
      naming: 'en',
    });
    expect(FretboardPresetSchema.safeParse({ name: 'Lekcja 3', query }).success).toBe(true);
  });
});
