import { act, screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';
import '@testing-library/jest-dom';
import ResetPasswordForm from '@/components/auth/ResetPasswordForm';
import { HASH_SESSION_TIMEOUT_MS } from '@/components/auth/useAuthHashSession';

// Mock Supabase browser client
const mockUpdateUser = jest.fn();
const mockUpdateLocale = jest.fn();

jest.mock('@/app/actions/profile-settings', () => ({
  updateLocaleAction: (...args: unknown[]) => mockUpdateLocale(...args),
}));

// The browser session seam runs for real over this client. Without the mock the
// session check would attempt a real network getUser() and never leave 'loading'.
const mockSetSession = jest.fn();
const mockGetUser = jest.fn();
const mockGetSession = jest.fn();

jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => ({
    auth: {
      setSession: mockSetSession,
      getUser: mockGetUser,
      getSession: mockGetSession,
      updateUser: mockUpdateUser,
    },
  })),
}));

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: mockPush }) }));

/** An access token of one session, as far as the browser reads it. */
const tokenOf = (sessionId: string) =>
  `h.${btoa(JSON.stringify({ session_id: sessionId })).replace(/=+$/, '')}.s`;
const signedInWith = (sessionId: string) =>
  mockGetSession.mockResolvedValue({ data: { session: { access_token: tokenOf(sessionId) } } });
const USED_UP =
  '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid';

const setHash = (hash: string) => {
  window.location.hash = hash;
};

/** Renders and waits until the session check let the fields through. */
const renderForm = async () => {
  render(<ResetPasswordForm />);
  await screen.findByLabelText(/^new password$/i);
};

describe('ResetPasswordForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    setHash('');
    signedInWith('an-ordinary-sign-in');
    // Default: an existing (PKCE cookie) session, the normal in-app path.
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    mockSetSession.mockResolvedValue({ data: {}, error: null });
    mockUpdateLocale.mockResolvedValue({});
  });

  afterEach(() => {
    setHash('');
  });

  describe('Rendering', () => {
    it('should render reset password form with password fields', async () => {
      await renderForm();

      expect(screen.getByLabelText(/^new password$/i)).toBeInTheDocument();
      expect(screen.getByLabelText(/confirm password/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /reset password/i })).toBeInTheDocument();

      // Settle the session check so its state update lands inside act().
      await waitFor(() => expect(mockGetUser).toHaveBeenCalled());
    });

    it('should render password requirements', async () => {
      await renderForm();

      // The hint must state the rule StrongPasswordSchema enforces (8+, a
      // letter, a number). It used to say "Minimum 6 characters", so a user
      // following it hit a validation error on submit.
      expect(screen.getByText(/minimum 8 characters/i)).toBeInTheDocument();

      await waitFor(() => expect(mockGetUser).toHaveBeenCalled());
    });
  });

  describe('Form Validation', () => {
    it('should show error for password shorter than 8 characters', async () => {
      await renderForm();

      const passwordInput = screen.getByLabelText(/^new password$/i);
      // One short of the limit, with the letter and the number the rule asks for.
      fireEvent.change(passwordInput, { target: { value: 'abcde12' } });
      fireEvent.blur(passwordInput);

      await waitFor(() => {
        expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument();
      });
    });

    it('should show error when passwords do not match', async () => {
      await renderForm();

      fireEvent.change(screen.getByLabelText(/^new password$/i), {
        target: { value: 'password123' },
      });
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: 'different123' },
      });

      const submitButton = screen.getByRole('button', {
        name: /reset password/i,
      });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(screen.getByText(/passwords don't match/i)).toBeInTheDocument();
      });
    });

    it('should show error when new password is empty', async () => {
      await renderForm();

      const passwordInput = screen.getByLabelText(/^new password$/i);
      fireEvent.change(passwordInput, { target: { value: '' } });
      fireEvent.blur(passwordInput);

      await waitFor(() => {
        expect(screen.getByText(/password must be at least 8 characters/i)).toBeInTheDocument();
      });
    });

    it('should show error when confirm password is empty', async () => {
      await renderForm();

      const confirmInput = screen.getByLabelText(/confirm password/i);
      fireEvent.change(confirmInput, { target: { value: '' } });
      fireEvent.blur(confirmInput);

      await waitFor(() => {
        expect(screen.getByText(/please confirm your password/i)).toBeInTheDocument();
      });
    });

    it('should not submit form with validation errors', async () => {
      await renderForm();

      const submitButton = screen.getByRole('button', {
        name: /reset password/i,
      });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(mockUpdateUser).not.toHaveBeenCalled();
      });
    });
  });

  describe('Form Submission', () => {
    it('should call updateUser with new password on valid submission', async () => {
      mockUpdateUser.mockResolvedValue({
        data: { user: { id: '123' } },
        error: null,
      });

      await renderForm();

      fireEvent.change(screen.getByLabelText(/^new password$/i), {
        target: { value: 'newpassword123' },
      });
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: 'newpassword123' },
      });

      fireEvent.click(screen.getByRole('button', { name: /reset password/i }));

      await waitFor(() => {
        expect(mockUpdateUser).toHaveBeenCalledWith({
          password: 'newpassword123',
          data: { password_pending: false },
        });
      });
    });

    it('should show success message on successful reset', async () => {
      mockUpdateUser.mockResolvedValue({
        data: { user: { id: '123' } },
        error: null,
      });

      await renderForm();

      fireEvent.change(screen.getByLabelText(/^new password$/i), {
        target: { value: 'newpassword123' },
      });
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: 'newpassword123' },
      });

      fireEvent.click(screen.getByRole('button', { name: /reset password/i }));

      await waitFor(() => {
        expect(screen.getByText(/password reset successfully/i)).toBeInTheDocument();
      });
    });

    it('offers a button to go to the dashboard right after the change', async () => {
      mockUpdateUser.mockResolvedValue({ data: { user: { id: '123' } }, error: null });

      await renderForm();
      fireEvent.change(screen.getByLabelText(/^new password$/i), {
        target: { value: 'newpassword123' },
      });
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: 'newpassword123' },
      });
      fireEvent.click(screen.getByRole('button', { name: /reset password/i }));

      expect(await screen.findByRole('button', { name: /continue now/i })).toBeInTheDocument();
      expect(screen.queryByLabelText(/^new password$/i)).not.toBeInTheDocument();
    });

    it('should show error message on reset failure', async () => {
      mockUpdateUser.mockResolvedValue({
        data: null,
        error: { message: 'Invalid reset token' },
      });

      await renderForm();

      fireEvent.change(screen.getByLabelText(/^new password$/i), {
        target: { value: 'newpassword123' },
      });
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: 'newpassword123' },
      });

      fireEvent.click(screen.getByRole('button', { name: /reset password/i }));

      await waitFor(() => {
        expect(screen.getByText(/could not save the password/i)).toBeInTheDocument();
      });
    });

    // "Could not save the password. Try again." sent people round in circles:
    // the same password is refused every time.
    it.each([
      ['New password should be different from the old password.', /that is your current password/i],
      ['Password cannot be longer than 72 characters', /the password is too long/i],
    ])('says why the auth server refused: %s', async (serverMessage, shown) => {
      mockUpdateUser.mockResolvedValue({ data: null, error: { message: serverMessage } });

      await renderForm();
      for (const label of [/^new password$/i, /confirm password/i]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value: 'newpassword123' } });
      }
      fireEvent.click(screen.getByRole('button', { name: /reset password/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent(shown);
      expect(screen.queryByText(/could not save the password/i)).not.toBeInTheDocument();
    });

    it('should disable submit button while submitting', async () => {
      // Never answers: a late answer would land in another test.
      mockUpdateUser.mockReturnValueOnce(new Promise(() => {}));

      await renderForm();

      fireEvent.change(screen.getByLabelText(/^new password$/i), {
        target: { value: 'newpassword123' },
      });
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: 'newpassword123' },
      });

      const submitButton = screen.getByRole('button', {
        name: /reset password/i,
      });
      fireEvent.click(submitButton);

      await waitFor(() => {
        expect(submitButton).toBeDisabled();
      });
    });

    it('should show loading state while submitting', async () => {
      // Never answers: a late answer would land in another test.
      mockUpdateUser.mockReturnValueOnce(new Promise(() => {}));

      await renderForm();

      fireEvent.change(screen.getByLabelText(/^new password$/i), {
        target: { value: 'newpassword123' },
      });
      fireEvent.change(screen.getByLabelText(/confirm password/i), {
        target: { value: 'newpassword123' },
      });

      fireEvent.click(screen.getByRole('button', { name: /reset password/i }));

      await waitFor(() => {
        expect(screen.getByText(/resetting/i)).toBeInTheDocument();
      });
    });
  });

  // A dead invitation leads here (#2373), so this can be an account's first password.
  describe('language of the account', () => {
    const save = async () => {
      await renderForm();
      for (const label of [/^new password$/i, /confirm password/i]) {
        fireEvent.change(screen.getByLabelText(label), { target: { value: 'newpassword123' } });
      }
      fireEvent.click(screen.getByRole('button', { name: /reset password/i }));
      await waitFor(() => expect(mockUpdateUser).toHaveBeenCalled());
    };
    const pending = {
      data: { user: { id: 'user-1', user_metadata: { password_pending: true } } },
      error: null,
    };

    it('is the one the page was read in, for a first password', async () => {
      mockGetUser.mockResolvedValue(pending);
      mockUpdateUser.mockResolvedValue({ error: null });
      await save();
      await waitFor(() => expect(mockUpdateLocale).toHaveBeenCalledWith('en'));
      // An invited student has not said their level yet; onboarding asks.
      fireEvent.click(await screen.findByRole('button', { name: /continue now/i }));
      expect(mockPush).toHaveBeenCalledWith('/onboarding');
    });

    it('stays as it was for somebody who had a password', async () => {
      mockUpdateUser.mockResolvedValue({ error: null });
      await save();
      expect(await screen.findByText(/password (changed|reset|updated)/i)).toBeInTheDocument();
      expect(mockUpdateLocale).not.toHaveBeenCalled();
    });

    it('is not saved when the password was refused', async () => {
      mockGetUser.mockResolvedValue(pending);
      mockUpdateUser.mockResolvedValue({ error: { message: 'weak' } });
      await save();
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(mockUpdateLocale).not.toHaveBeenCalled();
    });

    it('does not stop the password when nobody can tell who is signed in', async () => {
      // The page finds the session; the question asked on saving fails.
      mockGetUser
        .mockResolvedValueOnce({ data: { user: { id: 'user-1' } }, error: null })
        .mockRejectedValue(new Error('network'));
      mockUpdateUser.mockResolvedValue({ error: null });
      await save();
      expect(mockGetUser).toHaveBeenCalledTimes(2);
      expect(mockUpdateLocale).not.toHaveBeenCalled();
    });
  });

  describe('Password Visibility Toggle', () => {
    it('should toggle new password visibility', async () => {
      await renderForm();

      const passwordInput = screen.getByLabelText(/^new password$/i);
      const toggleButton = screen.getAllByRole('button', {
        name: /show password/i,
      })[0];

      expect(passwordInput).toHaveAttribute('type', 'password');

      fireEvent.click(toggleButton);

      await waitFor(() => {
        expect(passwordInput).toHaveAttribute('type', 'text');
      });
    });

    it('should toggle confirm password visibility', async () => {
      await renderForm();

      const confirmInput = screen.getByLabelText(/confirm password/i);
      const toggleButton = screen.getAllByRole('button', {
        name: /show password/i,
      })[1];

      expect(confirmInput).toHaveAttribute('type', 'password');

      fireEvent.click(toggleButton);

      await waitFor(() => {
        expect(confirmInput).toHaveAttribute('type', 'text');
      });
    });
  });

  /**
   * REGRESSION: recovery links hand the session over in the URL fragment, which
   * never reaches the server, so /auth/callback cannot consume it. Before this
   * was handled, the form rendered with no session and updateUser() failed with
   * the useless "Auth session missing!".
   */
  describe('Recovery link session handover', () => {
    it('establishes a session from a recovery fragment', async () => {
      setHash('#access_token=tok-abc&refresh_token=ref-xyz&type=recovery&expires_in=3600');

      render(<ResetPasswordForm />);

      await waitFor(() => {
        expect(mockSetSession).toHaveBeenCalledWith({
          access_token: 'tok-abc',
          refresh_token: 'ref-xyz',
        });
      });
      // getUser is the no-hash fallback; it must not run when a token was used.
      expect(mockGetUser).not.toHaveBeenCalled();
      expect(await screen.findByLabelText(/^new password$/i)).toBeInTheDocument();
    });

    it('strips the tokens from the URL once the session is set', async () => {
      const replaceState = jest.spyOn(window.history, 'replaceState');
      setHash('#access_token=tok-abc&refresh_token=ref-xyz&type=recovery');

      render(<ResetPasswordForm />);

      await waitFor(() => expect(replaceState).toHaveBeenCalled());
      expect(replaceState.mock.calls[0][2]).not.toContain('access_token');
      replaceState.mockRestore();
    });

    it('ignores a fragment whose type is not recovery', async () => {
      // An invite hash must not silently authenticate on this page.
      setHash('#access_token=tok-abc&refresh_token=ref-xyz&type=invite');

      render(<ResetPasswordForm />);

      await waitFor(() => expect(mockGetUser).toHaveBeenCalled());
      expect(mockSetSession).not.toHaveBeenCalled();
    });

    it('shows an actionable error for an expired link', async () => {
      setHash(
        '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'
      );

      render(<ResetPasswordForm />);

      expect(await screen.findByText(/password reset link has expired/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /request a new reset link/i })).toBeInTheDocument();
      // The dead form must be gone, not merely annotated.
      expect(screen.queryByLabelText(/^new password$/i)).not.toBeInTheDocument();
    });

    // /accept-invitation goes on with an invitee's session here; this page must
    // not: somebody else's old link would offer a new password for whoever is
    // signed in on a shared computer.
    it.each([
      ['with a password', { password_pending: false }],
      ['invited, without a password yet', { password_pending: true }],
    ])('keeps a dead link an error for a person signed in %s', async (_who, user_metadata) => {
      mockGetUser.mockResolvedValue({
        data: { user: { id: 'user-1', user_metadata } },
        error: null,
      });
      setHash(
        '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid'
      );

      render(<ResetPasswordForm />);

      expect(await screen.findByTestId('reset-link-error')).toBeInTheDocument();
      expect(screen.queryByLabelText(/^new password$/i)).not.toBeInTheDocument();
    });

    describe('the mail opened again in the browser the link signed in', () => {
      const openedOnce = async () => {
        setHash(`#access_token=${tokenOf('from-link')}&refresh_token=ref&type=recovery`);
        const { unmount } = render(<ResetPasswordForm />);
        await screen.findByLabelText(/^new password$/i);
        unmount();
      };

      it('goes back to the form', async () => {
        await openedOnce();
        signedInWith('from-link');
        setHash(USED_UP);
        await renderForm();
        expect(screen.queryByTestId('reset-link-error')).not.toBeInTheDocument();
      });

      it('stays an error once somebody else signed in there', async () => {
        await openedOnce();
        signedInWith('somebody-else');
        setHash(USED_UP);
        render(<ResetPasswordForm />);
        expect(await screen.findByTestId('reset-link-error')).toBeInTheDocument();
      });
    });

    it('shows an actionable error when there is no session at all', async () => {
      mockGetUser.mockResolvedValue({ data: { user: null }, error: null });

      render(<ResetPasswordForm />);

      expect(await screen.findByText(/invalid or has already been used/i)).toBeInTheDocument();
      expect(screen.queryByLabelText(/^new password$/i)).not.toBeInTheDocument();
    });

    it('surfaces an error when the token exchange itself fails', async () => {
      mockSetSession.mockResolvedValue({ data: {}, error: { message: 'bad token' } });
      setHash('#access_token=tok-abc&refresh_token=ref-xyz&type=recovery');

      render(<ResetPasswordForm />);

      expect(await screen.findByText(/password reset link has expired/i)).toBeInTheDocument();
    });

    it('lets the user try the form when the session check never answers', async () => {
      jest.useFakeTimers();
      mockGetUser.mockReturnValue(new Promise(() => {}));

      render(<ResetPasswordForm />);
      expect(screen.getByTestId('auth-wait')).toBeInTheDocument();

      await act(async () => {
        jest.advanceTimersByTime(HASH_SESSION_TIMEOUT_MS);
      });
      jest.useRealTimers();

      expect(await screen.findByLabelText(/^new password$/i)).toBeInTheDocument();
    });

    it('never shows the raw server description for an unknown error', async () => {
      setHash('#error=server_error&error_description=Raw+gotrue+sentence');

      render(<ResetPasswordForm />);

      expect(await screen.findByText(/invalid or has already been used/i)).toBeInTheDocument();
      expect(screen.queryByText(/raw gotrue sentence/i)).not.toBeInTheDocument();
    });
  });
});
