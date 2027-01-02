import { renderHook } from '@testing-library/react';

import { getReducedMotion, useReducedMotion } from './useReducedMotion';

const originalMatchMedia = window.matchMedia;

/** A browser that answers the reduced-motion query with `isReduced`. */
const preferReducedMotion = (isReduced: boolean) => {
  window.matchMedia = (query: string) =>
    ({
      matches: isReduced && query === '(prefers-reduced-motion: reduce)',
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
};

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

describe.each([
  ['asks for reduced motion', true],
  ['has no preference', false],
])('when the system %s', (_name, isReduced) => {
  beforeEach(() => preferReducedMotion(isReduced));

  it(`useReducedMotion returns ${isReduced}`, () => {
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(isReduced);
  });

  it(`getReducedMotion returns ${isReduced}`, () => {
    expect(getReducedMotion()).toBe(isReduced);
  });
});
