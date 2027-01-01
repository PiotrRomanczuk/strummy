/** Feature-row islands: the drawn check mark and the screenshot parallax. */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { LandingDrawnCheck } from './LandingDrawnCheck';
import { LandingParallax } from './LandingParallax';

const mockReducedMotion = jest.fn(() => false);
const mockDiv = jest.fn();

jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReducedMotion(),
}));
jest.mock('framer-motion', () => ({
  useScroll: () => ({ scrollYProgress: 'progress' }),
  useTransform: () => 'drift',
  motion: {
    div: (props: { className?: string; style?: { y: unknown }; children: React.ReactNode }) => {
      mockDiv(props);
      return <div className={props.className}>{props.children}</div>;
    },
  },
}));

describe('LandingDrawnCheck', () => {
  it('is decorative and starts undrawn, with its delay on the stroke', () => {
    const { container } = render(<LandingDrawnCheck className="size-4" delay="delay-[300ms]" />);

    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg).toHaveClass('size-4');
    expect(container.querySelector('path')).toHaveClass(
      '[stroke-dashoffset:1]',
      'group-data-[inview=true]/inview:[stroke-dashoffset:0]',
      'delay-[300ms]'
    );
  });
});

describe('LandingParallax', () => {
  afterEach(() => {
    mockDiv.mockClear();
    mockReducedMotion.mockReturnValue(false);
  });

  it('drifts its child with the scroll', () => {
    render(<LandingParallax>Shot</LandingParallax>);

    expect(screen.getByText('Shot')).toBeInTheDocument();
    expect(mockDiv.mock.calls[0][0].style).toEqual({ y: 'drift' });
  });

  it('keeps the child still under reduced motion', () => {
    mockReducedMotion.mockReturnValue(true);
    render(<LandingParallax>Shot</LandingParallax>);

    expect(mockDiv.mock.calls[0][0].style).toEqual({ y: 0 });
  });
});
