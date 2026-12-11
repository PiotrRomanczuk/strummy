import { screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AuthHashErrorBanner } from './AuthHashErrorBanner';

let mockPathname = '/';
jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));

const EXPIRED = '#error=access_denied&error_code=otp_expired&error_description=Email+link+expired';

const open = (path: string) => {
  mockPathname = path;
  window.history.replaceState(null, '', `${path}${EXPIRED}`);
};

afterEach(() => window.history.replaceState(null, '', '/'));

describe('AuthHashErrorBanner', () => {
  it('names an expired link on an ordinary page and clears the hash', async () => {
    open('/dashboard');
    renderWithIntl(<AuthHashErrorBanner />);

    expect(await screen.findByText(/invitation link has expired/i)).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('stays silent on /accept-invitation, which has its own dead-link screen', async () => {
    open('/accept-invitation');
    renderWithIntl(<AuthHashErrorBanner />);

    await waitFor(() => expect(screen.queryByText(/expired/i)).not.toBeInTheDocument());
    // The page reads the fragment itself, so the banner must not strip it first.
    expect(window.location.hash).toContain('otp_expired');
  });
});
