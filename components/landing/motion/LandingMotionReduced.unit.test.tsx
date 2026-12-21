/**
 * Reduced motion, checked at the point where it takes effect: the transition
 * handed to framer-motion and whether the count-up animation starts at all.
 */
import type { SVGProps } from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { LandingChordDiagram } from './LandingChordDiagram';
import { LandingCountUp } from './LandingCountUp';

const mockReducedMotion = jest.fn(() => false);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReducedMotion(),
}));

const mockAnimate = jest.fn((_from: number, _to: number, _options: unknown) => ({
  stop: jest.fn(),
}));

type CircleProps = SVGProps<SVGCircleElement> & {
  initial?: unknown;
  whileInView?: unknown;
  viewport?: unknown;
  transition?: unknown;
};

jest.mock('framer-motion', () => ({
  motion: {
    circle: ({ initial, whileInView, viewport, transition, ...rest }: CircleProps) => {
      void whileInView;
      void viewport;
      return (
        <circle
          {...rest}
          data-initial={JSON.stringify(initial)}
          data-transition={JSON.stringify(transition)}
        />
      );
    },
  },
  useInView: () => true,
  animate: (from: number, to: number, options: unknown) => mockAnimate(from, to, options),
}));

const transitions = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('circle')).map((c) =>
    JSON.parse(c.getAttribute('data-transition') ?? '{}')
  );

describe('reduced motion', () => {
  afterEach(() => {
    mockReducedMotion.mockReturnValue(false);
    mockAnimate.mockClear();
  });

  it('lands the chord fingers with a staggered spring by default', () => {
    const { container } = renderWithIntl(<LandingChordDiagram name="G" />);

    const delays = transitions(container).map((t) => t.delay);
    expect(transitions(container).every((t) => t.type === 'spring')).toBe(true);
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(new Set(delays).size).toBe(3);
  });

  it('shows the chord fingers at once under reduced motion, from the same initial state', () => {
    mockReducedMotion.mockReturnValue(true);
    const { container } = renderWithIntl(<LandingChordDiagram name="G" />);

    expect(transitions(container)).toEqual([{ duration: 0 }, { duration: 0 }, { duration: 0 }]);
    // `initial` must not depend on the flag: it is read once, before hydration knows the setting.
    expect(container.querySelector('circle')).toHaveAttribute(
      'data-initial',
      JSON.stringify({ scale: 0, opacity: 0 })
    );
  });

  it('counts up from zero once in view', () => {
    renderWithIntl(<LandingCountUp value={27} />);

    expect(mockAnimate).toHaveBeenCalledWith(0, 27, expect.objectContaining({ duration: 1.4 }));
  });

  it('never starts the count-up under reduced motion and keeps the final value', () => {
    mockReducedMotion.mockReturnValue(true);
    renderWithIntl(<LandingCountUp value={27} />);

    expect(mockAnimate).not.toHaveBeenCalled();
    expect(screen.getByText('27')).toBeInTheDocument();
  });
});
