/**
 * Scroll entrances after hydration: only what is still below the screen is put
 * in its "before" state; what the visitor already sees is never touched.
 */
import { act, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { LandingReveal } from '../Landing.Reveal';
import { LandingCountUp } from './LandingCountUp';

const mockReducedMotion = jest.fn(() => false);
jest.mock('@/hooks/useReducedMotion', () => ({
  getReducedMotion: () => mockReducedMotion(),
}));

const mockAnimate = jest.fn((_from: number, _to: number, _options: unknown) => ({
  stop: jest.fn(),
}));
jest.mock('framer-motion', () => ({
  motion: { div: 'div' },
  animate: (from: number, to: number, options: unknown) => mockAnimate(from, to, options),
}));

type Entry = Pick<IntersectionObserverEntry, 'isIntersecting'>;
let observers: { fire: (entry: Entry) => void; disconnect: jest.Mock }[] = [];

class FakeObserver {
  disconnect = jest.fn();
  constructor(callback: (entries: Entry[]) => void) {
    observers.push({ fire: (entry) => callback([entry]), disconnect: this.disconnect });
  }
  observe = jest.fn();
}

const placeAt = (top: number) =>
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top } as DOMRect);

const scrollIntoView = () => act(() => observers.forEach((o) => o.fire({ isIntersecting: true })));

beforeEach(() => {
  observers = [];
  Object.assign(window, { IntersectionObserver: FakeObserver, innerHeight: 800 });
});

afterEach(() => {
  jest.restoreAllMocks();
  mockReducedMotion.mockReturnValue(false);
  mockAnimate.mockClear();
});

describe('LandingReveal', () => {
  it('leaves a section that is already on screen as the server sent it', () => {
    placeAt(300);
    renderWithIntl(<LandingReveal>Steps</LandingReveal>);

    expect(screen.getByText('Steps')).not.toHaveAttribute('data-reveal');
    expect(observers).toHaveLength(0);
  });

  it('hides a section below the screen and reveals it once when scrolled to', () => {
    placeAt(1400);
    renderWithIntl(<LandingReveal>Features</LandingReveal>);
    const section = screen.getByText('Features');

    expect(section).toHaveAttribute('data-reveal', 'pending');
    act(() => observers[0].fire({ isIntersecting: false }));
    expect(section).toHaveAttribute('data-reveal', 'pending');

    scrollIntoView();
    expect(section).toHaveAttribute('data-reveal', 'shown');
    expect(observers[0].disconnect).toHaveBeenCalled();
  });

  it('hides only behind motion-safe, so reduced motion never loses the content', () => {
    placeAt(1400);
    renderWithIntl(<LandingReveal>Features</LandingReveal>);

    const classes = screen.getByText('Features').className.split(/\s+/);
    const hiding = classes.filter((c) => c.includes('opacity-0') || c.includes('translate-y'));
    expect(hiding.length).toBeGreaterThan(0);
    expect(hiding.every((c) => c.startsWith('motion-safe:'))).toBe(true);
  });
});

describe('LandingCountUp', () => {
  it('keeps the final value when it is on screen at hydration', () => {
    placeAt(300);
    renderWithIntl(<LandingCountUp value={27} />);

    expect(screen.getByText('27')).toBeInTheDocument();
    expect(mockAnimate).not.toHaveBeenCalled();
  });

  it('waits at zero below the screen and counts up when scrolled to', () => {
    placeAt(1400);
    renderWithIntl(<LandingCountUp value={27} suffix="+" />);

    expect(screen.getByText('0+')).toBeInTheDocument();
    expect(mockAnimate).not.toHaveBeenCalled();

    scrollIntoView();
    expect(mockAnimate).toHaveBeenCalledWith(0, 27, expect.objectContaining({ duration: 1.4 }));
  });

  it('never leaves the final value under reduced motion', () => {
    mockReducedMotion.mockReturnValue(true);
    placeAt(1400);
    renderWithIntl(<LandingCountUp value={27} />);

    expect(screen.getByText('27')).toBeInTheDocument();
    expect(observers).toHaveLength(0);
  });
});
