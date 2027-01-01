/**
 * What analytics is told about a signed-in account, and when: the library is set up
 * first, and the account is named by its id and roles only.
 */
import { render } from '@testing-library/react';
import posthog from 'posthog-js';

import { PostHogIdentify } from './PostHogIdentify';
import { PostHogPageView } from './PostHogPageView';
import { PostHogProvider } from './PostHogProvider';

jest.mock('posthog-js', () => {
  const client = {
    __loaded: false,
    init: jest.fn(() => {
      client.__loaded = true;
    }),
    identify: jest.fn(),
    reset: jest.fn(),
    capture: jest.fn(),
  };
  return { __esModule: true, default: client };
});
jest.mock('posthog-js/react', () => ({
  PostHogProvider: ({ children }: { children: React.ReactNode }) => children,
  usePostHog: () => jest.requireMock('posthog-js').default,
}));

jest.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useSearchParams: () => new URLSearchParams(),
}));

const client = posthog as unknown as { __loaded: boolean };

const renderAs = (userId: string | null) =>
  render(
    <PostHogProvider>
      <PostHogPageView />
      <PostHogIdentify userId={userId} isAdmin={false} isTeacher isStudent={false} />
    </PostHogProvider>
  );

const firstCall = (mock: (...args: never[]) => unknown) =>
  jest.mocked(mock).mock.invocationCallOrder[0];

describe('PostHogIdentify', () => {
  const previousKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;

  beforeEach(() => {
    jest.clearAllMocks();
    client.__loaded = false;
    process.env.NEXT_PUBLIC_POSTHOG_KEY = 'phc_test';
  });

  afterAll(() => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = previousKey;
  });

  it('identifies by id and roles, after the library is set up', () => {
    renderAs('account-1');

    expect(posthog.identify).toHaveBeenCalledWith('account-1', {
      is_admin: false,
      is_teacher: true,
      is_student: false,
    });
    expect(firstCall(posthog.init)).toBeLessThan(firstCall(posthog.identify));
  });

  it('resets for a visitor, after the library is set up', () => {
    renderAs(null);

    expect(firstCall(posthog.init)).toBeLessThan(firstCall(posthog.reset));
  });

  it('calls nothing where analytics is not set up', () => {
    process.env.NEXT_PUBLIC_POSTHOG_KEY = '';
    renderAs('account-1');
    renderAs(null);

    expect(posthog.identify).not.toHaveBeenCalled();
    expect(posthog.reset).not.toHaveBeenCalled();
    expect(posthog.capture).not.toHaveBeenCalled();
  });
});
