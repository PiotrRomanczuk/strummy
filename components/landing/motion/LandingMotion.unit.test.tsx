/** Motion islands must never change what the page says: same text, final numbers, a labelled chord. */
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';
import { LandingChordDiagram } from './LandingChordDiagram';
import { LandingCountUp } from './LandingCountUp';
import { LandingStagger, LandingStaggerItem } from './LandingStagger';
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
  afterEach(() => mockReducedMotion.mockReturnValue(false));

  it('keeps the sentence intact when it splits it into words', () => {
    renderWithIntl(
      <h1>
        <LandingWords parts={PARTS} />
      </h1>
    );

    expect(screen.getByRole('heading')).toHaveTextContent('Never wonder what were we doing again.');
    expect(screen.getByText('doing').closest('em')).toHaveTextContent('what were we doing');
  });

  it('renders plain text with a static underline under reduced motion', () => {
    mockReducedMotion.mockReturnValue(true);
    renderWithIntl(
      <h1>
        <LandingWords parts={PARTS} />
      </h1>
    );

    expect(screen.getByRole('heading')).toHaveTextContent('Never wonder what were we doing again.');
    expect(screen.getByText('what were we doing')).toHaveClass('underline');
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

describe('LandingStagger', () => {
  it('renders every item', () => {
    renderWithIntl(
      <LandingStagger>
        <LandingStaggerItem>16:00</LandingStaggerItem>
        <LandingStaggerItem>17:00</LandingStaggerItem>
      </LandingStagger>
    );

    expect(screen.getByText('16:00')).toBeInTheDocument();
    expect(screen.getByText('17:00')).toBeInTheDocument();
  });
});

describe('LandingChordDiagram', () => {
  it('is labelled with the chord name and shows three fingers', () => {
    const { container } = renderWithIntl(<LandingChordDiagram name="G" />);

    expect(screen.getByRole('img', { name: 'G' })).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(3);
  });

  it('still shows the chord under reduced motion', () => {
    mockReducedMotion.mockReturnValue(true);
    const { container } = renderWithIntl(<LandingChordDiagram name="G" />);
    mockReducedMotion.mockReturnValue(false);

    expect(screen.getByRole('img', { name: 'G' })).toBeInTheDocument();
    expect(container.querySelectorAll('circle')).toHaveLength(3);
  });
});
