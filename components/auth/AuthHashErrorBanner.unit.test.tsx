import { act, screen } from '@testing-library/react';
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

    // A dead password-reset link can land here too, so the words fit both kinds.
    expect(
      await screen.findByText(/has expired or was already used.*Forgot password.*invitation/i)
    ).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  // On the last two the reader followed a password-reset link: "ask your teacher
  // for a new invitation" is the wrong advice.
  it.each(['/accept-invitation', '/reset-password', '/auth/auth-code-error'])(
    'stays silent on %s, which says itself that the link did not work',
    async (path) => {
      open(path);
      renderWithIntl(<AuthHashErrorBanner />);
      // The sentence is set in a microtask after the effect.
      await act(async () => undefined);

      expect(screen.queryByText(/expired/i)).not.toBeInTheDocument();
      // The page reads the fragment itself, so the banner must not strip it first.
      expect(window.location.hash).toContain('otp_expired');
    }
  );
});
