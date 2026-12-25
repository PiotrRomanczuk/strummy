import { render } from '@testing-library/react';
import posthog from 'posthog-js';

import { PostHogProvider } from './PostHogProvider';

jest.mock('posthog-js', () => ({ __esModule: true, default: { init: jest.fn() } }));
jest.mock('posthog-js/react', () => ({
  PostHogProvider: ({ children }: { children: React.ReactNode }) => children,
}));

describe('PostHogProvider', () => {
  const previousKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

  beforeEach(() => {
    jest.mocked(posthog.init).mockClear();
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = previousKey;
    window.history.replaceState(null, '', '/');
  });

  // Analytics records the address of a page; this one carries a signed token.
  it.each([
    ['/dashboard', 1],
    ['/unsubscribe?token=signed', 0],
  ])('on %s starts analytics %i times', (address, times) => {
    window.history.replaceState(null, '', address);
    render(<PostHogProvider>page</PostHogProvider>);
    expect(posthog.init).toHaveBeenCalledTimes(times);
  });
});
