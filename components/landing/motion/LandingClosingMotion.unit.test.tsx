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

    expect(screen.getByTestId('progress')).toHaveAttribute('aria-hidden', 'true');
  });

  it('drops the progress line under reduced motion', () => {
    mockReducedMotion.mockReturnValue(true);
    render(<LandingNavShell>Bar</LandingNavShell>);

    expect(screen.queryByTestId('progress')).not.toBeInTheDocument();
    expect(screen.getByText('Bar')).toBeInTheDocument();
  });
});

describe('LandingIntegrationIcon', () => {
  const drawing = (index: number) => {
    const { container } = render(<LandingIntegrationIcon index={index} />);
    const svg = container.querySelector('svg');
    return { svg, path: svg?.querySelector('path')?.getAttribute('d') };
  };

  it('gives each of the four integrations its own drawing, hidden from screen readers', () => {
    const icons = [0, 1, 2, 3].map(drawing);

    for (const { svg, path } of icons) {
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(path).toBeTruthy();
    }
    expect(new Set(icons.map((icon) => icon.path)).size).toBe(4);
  });
});

describe('LandingFretboard', () => {
  it('is hidden from screen readers', () => {
    const { container } = render(<LandingFretboard />);

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
  });
});
