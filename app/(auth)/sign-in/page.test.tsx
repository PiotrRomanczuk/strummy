import { act, screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';
import SignInPage from './page';
import { useRouter, useSearchParams } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { signIn as signInAction, resendVerificationEmail } from '@/app/auth/actions';
import { DEMO_PASSWORD, DEMO_TEACHER_EMAIL } from '@/lib/demo/demo-accounts.constants';

// The page has been rewritten as an inline form (no longer delegates to a
// <SignInForm> child) and reads `?demo=true` via useSearchParams() to
// auto-fill/submit the demo account. Mock next/navigation with BOTH hooks —
// a useRouter-only mock leaves useSearchParams() undefined and crashes.
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(),
  useSearchParams: jest.fn(),
}));

jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(),
}));

jest.mock('@/app/auth/actions', () => ({
  signIn: jest.fn(),
  resendVerificationEmail: jest.fn(),
}));

describe('SignInPage', () => {
  const mockRouter = {
    push: jest.fn(),
    refresh: jest.fn(),
  };
  const mockGetUser = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useRouter as jest.Mock).mockReturnValue(mockRouter);
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams());
    (createClient as jest.Mock).mockReturnValue({
      auth: {
        getUser: mockGetUser,
        signInWithOAuth: jest.fn(),
      },
    });
    mockGetUser.mockResolvedValue({ data: { user: null } });
  });

  it('renders the sign in form once the auth check completes', async () => {
    render(<SignInPage />);

    expect(await screen.findByRole('heading', { name: /^Sign\s*in\s*\.$/ })).toBeInTheDocument();
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByTestId('signin-email')).toBeInTheDocument();
    expect(screen.getByTestId('signin-password')).toBeInTheDocument();
    expect(screen.getByTestId('signin-button')).toHaveTextContent('Sign in');
  });

  it('points newcomers at the teacher interest form, not a sign-up page', async () => {
    render(<SignInPage />);

    const link = await screen.findByTestId('signin-for-teachers');
    expect(link).toHaveTextContent('Start your studio →');
    expect(link).toHaveAttribute('href', '/for-teachers');
  });

  it('fills the demo credentials when "Try the demo studio" is clicked', async () => {
    render(<SignInPage />);

    fireEvent.click(await screen.findByRole('button', { name: /Try the demo studio/ }));

    expect(screen.getByTestId('signin-email')).toHaveValue(DEMO_TEACHER_EMAIL);
    expect(screen.getByTestId('signin-password')).toHaveValue(DEMO_PASSWORD);
  });

  it('redirects to the dashboard if already authenticated', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    render(<SignInPage />);

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/dashboard'));
  });

  it('signs in and redirects to the dashboard on success', async () => {
    (signInAction as jest.Mock).mockResolvedValue({ success: true });

    render(<SignInPage />);
    await screen.findByTestId('signin-button');

    fireEvent.change(screen.getByTestId('signin-email'), { target: { value: DEMO_TEACHER_EMAIL } });
    fireEvent.change(screen.getByTestId('signin-password'), { target: { value: DEMO_PASSWORD } });
    fireEvent.click(screen.getByTestId('signin-button'));

    await waitFor(() =>
      expect(signInAction).toHaveBeenCalledWith(DEMO_TEACHER_EMAIL, DEMO_PASSWORD)
    );
    await waitFor(() => expect(mockRouter.refresh).toHaveBeenCalled());
    expect(mockRouter.push).toHaveBeenCalledWith('/dashboard');
  });

  it('returns to the ?redirect= deep link after signing in', async () => {
    (useSearchParams as jest.Mock).mockReturnValue(
      new URLSearchParams('redirect=/dashboard/lessons/abc')
    );
    (signInAction as jest.Mock).mockResolvedValue({ success: true });

    render(<SignInPage />);
    await screen.findByTestId('signin-button');
    fireEvent.change(screen.getByTestId('signin-email'), { target: { value: DEMO_TEACHER_EMAIL } });
    fireEvent.change(screen.getByTestId('signin-password'), { target: { value: DEMO_PASSWORD } });
    fireEvent.click(screen.getByTestId('signin-button'));

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/dashboard/lessons/abc'));
  });

  it('ignores an off-site ?redirect=', async () => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams('redirect=//evil.com'));
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });

    render(<SignInPage />);

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/dashboard'));
  });

  const fillAndSubmit = async (password = DEMO_PASSWORD) => {
    await screen.findByTestId('signin-button');
    fireEvent.change(screen.getByTestId('signin-email'), { target: { value: DEMO_TEACHER_EMAIL } });
    fireEvent.change(screen.getByTestId('signin-password'), { target: { value: password } });
    fireEvent.click(screen.getByTestId('signin-button'));
  };

  it('shows a recognised server error in the viewer language, above the fields', async () => {
    (signInAction as jest.Mock).mockResolvedValue({
      error:
        'Invalid email or password. If you haven\'t set a password yet, please use "Forgot password?" to create one.',
    });

    render(<SignInPage />);
    await fillAndSubmit('wrong-password');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Invalid email or password/);
    expect(mockRouter.push).not.toHaveBeenCalledWith('/dashboard');
  });

  it('replaces an unrecognised server error with the generic line', async () => {
    (signInAction as jest.Mock).mockResolvedValue({ error: 'AuthApiError: weird gotrue text' });

    render(<SignInPage />);
    await fillAndSubmit();

    expect(await screen.findByText('An unexpected error occurred')).toBeInTheDocument();
    expect(screen.queryByText(/weird gotrue text/)).not.toBeInTheDocument();
  });

  describe('when no answer comes back (offline, timeout, a deploy in between)', () => {
    const noAnswer = () => Promise.reject(new TypeError('Failed to fetch'));

    it('unlocks the form with a message, keeps what was typed, and the next try signs in', async () => {
      (signInAction as jest.Mock)
        .mockImplementationOnce(noAnswer)
        .mockResolvedValueOnce({ success: true });

      render(<SignInPage />);
      await fillAndSubmit();

      expect(await screen.findByRole('alert')).toHaveTextContent('An unexpected error occurred');
      expect(screen.getByTestId('signin-email')).toBeEnabled();
      expect(screen.getByTestId('signin-email')).toHaveValue(DEMO_TEACHER_EMAIL);
      expect(screen.getByTestId('signin-password')).toHaveValue(DEMO_PASSWORD);

      fireEvent.click(screen.getByTestId('signin-button'));
      await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/dashboard'));
    });

    it('?demo=true falls back to the form instead of "Opening the demo studio…" for ever', async () => {
      (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams('demo=true'));
      (signInAction as jest.Mock).mockImplementation(noAnswer);

      render(<SignInPage />);

      expect(await screen.findByTestId('signin-button')).toBeEnabled();
      expect(screen.getByRole('alert')).toHaveTextContent('An unexpected error occurred');
    });

    it('says so when the confirmation e-mail could not be asked for again', async () => {
      (signInAction as jest.Mock).mockResolvedValue({
        error:
          'Please confirm your email before signing in — check your inbox (and spam) for the confirmation link.',
        emailNotConfirmed: true,
      });
      (resendVerificationEmail as jest.Mock).mockImplementation(noAnswer);

      render(<SignInPage />);
      await fillAndSubmit();
      const resend = await screen.findByRole('button', { name: /Resend confirmation email/i });
      fireEvent.click(resend);

      expect(await screen.findByText('An unexpected error occurred')).toBeInTheDocument();
      expect(screen.queryByText(/Confirmation email sent/i)).not.toBeInTheDocument();
      expect(resend).toBeEnabled();
    });
  });

  it('locks the fields and both buttons while signing in', async () => {
    (signInAction as jest.Mock).mockReturnValue(new Promise(() => undefined));

    render(<SignInPage />);
    await fillAndSubmit();

    await waitFor(() => expect(screen.getByTestId('signin-email')).toBeDisabled());
    expect(screen.getByTestId('signin-password')).toBeDisabled();
    expect(screen.getByTestId('signin-button')).toBeDisabled();
    expect(screen.getByTestId('signin-demo')).toBeDisabled();
  });

  it('offers to resend the confirmation e-mail when the address is not confirmed', async () => {
    (signInAction as jest.Mock).mockResolvedValue({
      error:
        'Please confirm your email before signing in — check your inbox (and spam) for the confirmation link.',
      emailNotConfirmed: true,
    });
    (resendVerificationEmail as jest.Mock).mockResolvedValue({ success: true });

    render(<SignInPage />);
    await fillAndSubmit();
    fireEvent.click(await screen.findByRole('button', { name: /Resend confirmation email/i }));

    await waitFor(() => expect(resendVerificationEmail).toHaveBeenCalledWith(DEMO_TEACHER_EMAIL));
    expect(await screen.findByText(/Confirmation email sent/i)).toBeInTheDocument();
  });

  it.each([
    ['account_deactivated', /This account is disabled/],
    ['profile_unavailable', /could not load your profile/],
  ])('explains ?error=%s from the proxy', async (code, text) => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams(`error=${code}`));

    render(<SignInPage />);

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.getByTestId('signin-email')).toBeInTheDocument();
  });

  // `profile_unavailable` leaves the session alive. Sending that person on to the
  // dashboard met the same refusal, and the page stayed on "Loading..." for good.
  describe('a signed-in visitor the proxy sent back', () => {
    beforeEach(() => mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } } }));

    it('sees the reason and the form, and is not sent round again', async () => {
      (useSearchParams as jest.Mock).mockReturnValue(
        new URLSearchParams('error=profile_unavailable')
      );

      render(<SignInPage />);

      expect(await screen.findByText(/could not load your profile/)).toBeInTheDocument();
      expect(screen.getByTestId('signin-button')).toBeEnabled();
      expect(mockRouter.push).not.toHaveBeenCalled();
    });

    it('sees them also when the page was already open and had just sent them on', async () => {
      const { rerender } = render(<SignInPage />);
      await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/dashboard'));
      expect(screen.getByTestId('auth-wait')).toBeInTheDocument();

      (useSearchParams as jest.Mock).mockReturnValue(
        new URLSearchParams('error=profile_unavailable')
      );
      rerender(<SignInPage />);

      expect(await screen.findByText(/could not load your profile/)).toBeInTheDocument();
      expect(screen.getByTestId('signin-button')).toBeEnabled();
      expect(mockRouter.push).toHaveBeenCalledTimes(1);
    });
  });

  it('ignores an unknown ?error= code', async () => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams('error=whatever'));

    render(<SignInPage />);

    await screen.findByTestId('signin-button');
    expect(screen.queryByTestId('signin-alerts')).not.toBeInTheDocument();
  });

  it('shows the checking state in the account card, not a bare text', async () => {
    mockGetUser.mockReturnValue(new Promise(() => undefined));

    render(<SignInPage />);

    expect(screen.getByTestId('auth-wait')).toHaveTextContent('Loading...');
    expect(screen.getByTestId('auth-logo')).toBeInTheDocument();
  });

  it('?demo=true signs into the demo studio without showing the form', async () => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams('demo=true'));
    (signInAction as jest.Mock).mockResolvedValue({ success: true });

    render(<SignInPage />);

    await waitFor(() =>
      expect(signInAction).toHaveBeenCalledWith(DEMO_TEACHER_EMAIL, DEMO_PASSWORD)
    );
    expect(screen.queryByTestId('signin-email')).not.toBeInTheDocument();
    expect(screen.getByText('Opening the demo studio…')).toBeInTheDocument();
  });

  it('?demo=true falls back to the form with the error when the demo sign-in fails', async () => {
    (useSearchParams as jest.Mock).mockReturnValue(new URLSearchParams('demo=true'));
    (signInAction as jest.Mock).mockResolvedValue({ error: 'An unexpected error occurred' });

    render(<SignInPage />);

    expect(await screen.findByTestId('signin-email')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('submits the demo credentials through the form ref', async () => {
    (signInAction as jest.Mock).mockResolvedValue({ success: true });
    jest.useFakeTimers();
    try {
      render(<SignInPage />);
      await act(async () => {
        await Promise.resolve();
      });
      fireEvent.click(screen.getByTestId('signin-demo'));
      await act(async () => {
        jest.advanceTimersByTime(150);
      });
      expect(signInAction).toHaveBeenCalledWith(DEMO_TEACHER_EMAIL, DEMO_PASSWORD);
    } finally {
      jest.useRealTimers();
    }
  });
});
