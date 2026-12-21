/** Closing-section islands: the nav shell, the drawn integration icons and the fretboard strip. */
import { act, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { LandingFretboard } from './LandingFretboard';
import { LandingIntegrationIcon } from './LandingIntegrationIcon';
import { LandingNavShell } from './LandingNavShell';

const mockReducedMotion = jest.fn(() => false);
let mockOnScroll: (y: number) => void = () => {};

jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReducedMotion(),
}));
jest.mock('framer-motion', () => ({
  useScroll: () => ({ scrollY: 'y', scrollYProgress: 'progress' }),
  useMotionValueEvent: (_value: unknown, _event: string, handler: (y: number) => void) => {
    mockOnScroll = handler;
  },
  motion: {
    div: ({
      className,
      'aria-hidden': ariaHidden,
    }: {
      className?: string;
      'aria-hidden'?: boolean;
    }) => <div data-testid="progress" aria-hidden={ariaHidden} className={className} />,
  },
}));

describe('LandingNavShell', () => {
  afterEach(() => mockReducedMotion.mockReturnValue(false));

  it('marks itself scrolled past the threshold and unmarks at the top', () => {
    render(<LandingNavShell>Bar</LandingNavShell>);
    const header = screen.getByTestId('landing-nav');
    expect(header).toHaveAttribute('data-scrolled', 'false');

    act(() => mockOnScroll(25));
    expect(header).toHaveAttribute('data-scrolled', 'true');

    act(() => mockOnScroll(0));
    expect(header).toHaveAttribute('data-scrolled', 'false');
  });

  it('shows the reading-progress line, hidden from assistive tech', () => {
    render(<LandingNavShell>Bar</LandingNavShell>);

    const line = screen.getByTestId('progress');
    expect(line).toHaveClass('origin-left');
    expect(line).toHaveAttribute('aria-hidden', 'true');
  });

  it('drops the progress line under reduced motion', () => {
    mockReducedMotion.mockReturnValue(true);
    render(<LandingNavShell>Bar</LandingNavShell>);

    expect(screen.queryByTestId('progress')).not.toBeInTheDocument();
    expect(screen.getByText('Bar')).toBeInTheDocument();
  });
});

describe('LandingIntegrationIcon', () => {
  it.each([0, 1, 2, 3])('icon %i is decorative and starts undrawn', (index) => {
    const { container } = render(<LandingIntegrationIcon index={index} />);

    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    const path = container.querySelector('path');
    expect(path?.getAttribute('d')).toBeTruthy();
    expect(path).toHaveClass(
      '[stroke-dashoffset:1]',
      'group-data-[inview=true]/inview:[stroke-dashoffset:0]',
      'motion-reduce:delay-0'
    );
  });
});

describe('LandingFretboard', () => {
  it('is decorative, with six strings that shiver on hover and five inlay dots', () => {
    const { container } = render(<LandingFretboard className="mt-12" />);
    const strip = container.firstElementChild;

    expect(strip).toHaveAttribute('aria-hidden', 'true');
    expect(strip).toHaveClass('mt-12');
    expect(container.querySelectorAll('[class*="landing-string"]')).toHaveLength(6);
    expect(container.querySelectorAll('[class*="landing-dot"]')).toHaveLength(5);
  });
});
