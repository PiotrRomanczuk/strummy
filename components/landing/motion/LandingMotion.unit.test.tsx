/** Motion islands must never change what the page says: same text, final numbers, a labelled chord. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
import { LandingChordDiagram } from './LandingChordDiagram';
import { LandingCountUp } from './LandingCountUp';
import { LandingStaggerItem } from './LandingStagger';
import { LandingWords } from './LandingWords';

const mockReducedMotion = jest.fn(() => false);
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReducedMotion(),
  getReducedMotion: () => mockReducedMotion(),
}));

const PARTS = [
  { text: 'Never wonder ' },
  { text: 'what were we doing', emphasis: true },
  { text: ' again.' },
];

describe('LandingWords', () => {
  it('keeps the sentence intact when it splits it into words', () => {
    renderWithIntl(
      <h1>
        <LandingWords parts={PARTS} />
      </h1>
    );

    expect(screen.getByRole('heading')).toHaveTextContent('Never wonder what were we doing again.');
    expect(screen.getByText('doing').closest('em')).toHaveTextContent('what were we doing');
  });

  it('draws the underline as an entrance only: its resting style is the full line', () => {
    renderWithIntl(
      <h1>
        <LandingWords parts={PARTS} />
      </h1>
    );

    const emphasis = screen.getByText('doing').closest('em');
    expect(emphasis).toHaveClass('bg-[length:100%_2px]');
    expect(emphasis?.className).toMatch(/motion-safe:animate-\[landing-underline/);
  });

  it('delays each word a little more than the one before', () => {
    renderWithIntl(
      <h1>
        <LandingWords parts={PARTS} />
      </h1>
    );

    const delay = (word: string) => parseFloat(screen.getByText(word).style.animationDelay);
    expect(delay('Never')).toBe(0);
    expect(delay('wonder')).toBeGreaterThan(delay('Never'));
    expect(delay('again.')).toBeGreaterThan(delay('doing'));
  });
});

describe('LandingCountUp', () => {
  it('shows the final value before it has scrolled into view', () => {
    renderWithIntl(<LandingCountUp value={27} />);

    expect(screen.getByText('27')).toBeInTheDocument();
  });

  it('formats large numbers for the locale and appends the suffix', () => {
    renderPolish(<LandingCountUp value={3800} suffix="+" />);

    expect(screen.getByText(/3\s800\+/)).toBeInTheDocument();
  });
});

describe('LandingStaggerItem', () => {
  it('renders every row, each entering after the one before', () => {
    renderWithIntl(
      <div>
        <LandingStaggerItem index={0}>16:00</LandingStaggerItem>
        <LandingStaggerItem index={1}>17:00</LandingStaggerItem>
      </div>
    );

    const delay = (text: string) => parseFloat(screen.getByText(text).style.animationDelay);
    expect(delay('17:00')).toBeGreaterThan(delay('16:00'));
  });
});

describe('LandingChordDiagram', () => {
  it('is labelled with the chord name and shows three fingers', () => {
    const { container } = renderWithIntl(<LandingChordDiagram name="G" />);

    expect(screen.getByRole('img', { name: 'G' })).toBeInTheDocument();
    const fingers = Array.from(container.querySelectorAll('circle'));
    expect(fingers).toHaveLength(3);
    const delays = fingers.map((f) => parseFloat(f.style.animationDelay));
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(new Set(delays).size).toBe(3);
  });
});
