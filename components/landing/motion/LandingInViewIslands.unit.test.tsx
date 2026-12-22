/** The scroll-triggered islands: the in-view marker and the walking status highlight. */
import { act, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { getStatusEntryClasses } from '@/lib/utils/status-dictionary';
import { LandingInView } from './LandingInView';
import { LandingStatusCycle } from './LandingStatusCycle';

const mockInView = jest.fn(() => false);
const mockReducedMotion = jest.fn(() => false);

jest.mock('framer-motion', () => ({ useInView: () => mockInView() }));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReducedMotion(),
}));

const LABELS = ['To learn', 'Started', 'Remembered', 'Mastered'];
const GOLD = getStatusEntryClasses({ tone: 'gold', noDot: true }).split(' ')[0];

const highlighted = () =>
  LABELS.filter((label) => screen.getByText(label).className.split(' ').includes(GOLD));

describe('LandingInView', () => {
  afterEach(() => mockInView.mockReturnValue(false));

  it('renders its children and stays unmarked until it is on screen', () => {
    renderWithIntl(<LandingInView className="grid">Rows</LandingInView>);

    const box = screen.getByText('Rows');
    expect(box).toHaveAttribute('data-inview', 'false');
    expect(box).toHaveClass('group/inview', 'grid');
  });

  it('marks itself once in view', () => {
    mockInView.mockReturnValue(true);
    renderWithIntl(<LandingInView>Rows</LandingInView>);

    expect(screen.getByText('Rows')).toHaveAttribute('data-inview', 'true');
  });
});

describe('LandingStatusCycle', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    jest.useRealTimers();
    mockInView.mockReturnValue(false);
    mockReducedMotion.mockReturnValue(false);
  });

  it('starts on the initial status and does not move while off screen', () => {
    renderWithIntl(<LandingStatusCycle labels={LABELS} initial={1} />);
    act(() => jest.advanceTimersByTime(5000));

    expect(highlighted()).toEqual(['Started']);
  });

  it('walks the highlight along the path while on screen, and wraps around', () => {
    mockInView.mockReturnValue(true);
    renderWithIntl(<LandingStatusCycle labels={LABELS} initial={1} />);

    act(() => jest.advanceTimersByTime(1500));
    expect(highlighted()).toEqual(['Remembered']);

    act(() => jest.advanceTimersByTime(4500));
    expect(highlighted()).toEqual(['Started']);
  });

  it('stays on the initial status under reduced motion', () => {
    mockInView.mockReturnValue(true);
    mockReducedMotion.mockReturnValue(true);
    renderWithIntl(<LandingStatusCycle labels={LABELS} initial={1} />);
    act(() => jest.advanceTimersByTime(5000));

    expect(highlighted()).toEqual(['Started']);
  });
});
