import { act, render as rtlRender, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';
import plMessages from '@/messages/pl.json';
import '@testing-library/jest-dom';
import AcceptInvitationForm from '@/components/auth/accept-invitation/AcceptInvitationForm';
import { HASH_SESSION_TIMEOUT_MS } from '@/components/auth/useAuthHashSession';

/**
 * This form had no test coverage while carrying the only working
 * fragment-to-session handover in the app. It was refactored onto the shared
 * useAuthHashSession hook (2026-07-30) so reset-password could reuse it, so its
 * behaviour is pinned here: the invite flow is how real students get an account.
 */
const mockSetSession = jest.fn();
const mockGetUser = jest.fn();
const mockUpdateUser = jest.fn();
const mockPush = jest.fn();
const mockUpdateLocale = jest.fn();
/** The roles of the person signed in by the link. */
const mockOwnProfile = jest.fn();

jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => ({
    auth: {
      setSession: mockSetSession,
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mockOwnProfile }) }) }),
  })),
}));

jest.mock('@/app/actions/profile-settings', () => ({
  updateLocaleAction: (...args: unknown[]) => mockUpdateLocale(...args),
}));

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

const setHash = (hash: string) => {
  window.location.hash = hash;
};

describe('AcceptInvitationForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setHash('');
    mockSetSession.mockResolvedValue({ data: {}, error: null });
    mockGetUser.mockResolvedValue({ data: { user: null }, error: null });
    mockUpdateUser.mockResolvedValue({ error: null });
    mockUpdateLocale.mockResolvedValue({});
    mockOwnProfile.mockResolvedValue({ data: { is_student: true }, error: null });
  });

  afterEach(() => setHash(''));

  it('shows a verifying state before the session is resolved', async () => {
    setHash('#access_token=tok&refresh_token=ref&type=invite');

    render(<AcceptInvitationForm />);

    expect(screen.getByText(/verifying your invite/i)).toBeInTheDocument();

    // Let the pending setSession settle inside act(), so the transition out of
    // the loading phase is not an update outside the test's control.
    expect(await screen.findByLabelText(/^create password$/i)).toBeInTheDocument();
  });

  it('establishes a session from an invite fragment and reveals the form', async () => {
    setHash('#access_token=tok-abc&refresh_token=ref-xyz&type=invite');

    render(<AcceptInvitationForm />);

    await waitFor(() => {
      expect(mockSetSession).toHaveBeenCalledWith({
        access_token: 'tok-abc',
        refresh_token: 'ref-xyz',
      });
    });
    expect(await screen.findByLabelText(/^create password$/i)).toBeInTheDocument();
  });

  it('accepts an existing cookie session with no fragment', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });

    render(<AcceptInvitationForm />);

    expect(await screen.findByLabelText(/^create password$/i)).toBeInTheDocument();
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it('reports an expired invite instead of showing the form', async () => {
    setHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+expired');

    render(<AcceptInvitationForm />);

    expect(await screen.findByTestId('invite-expired')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /this invitation has expired/i })).toBeVisible();
    expect(screen.queryByLabelText(/^create password$/i)).not.toBeInTheDocument();
  });

  it('shows exactly one message for a dead link', async () => {
    setHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+expired');

    render(<AcceptInvitationForm />);

    await screen.findByTestId('invite-expired');
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByText(/email link/i)).not.toBeInTheDocument();
  });

  it('reports an invalid invite when there is no token and no session', async () => {
    render(<AcceptInvitationForm />);

    expect(await screen.findByTestId('invite-invalid')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /link is not valid/i })).toBeVisible();
  });

  it('offers a new link and sign-in on a dead link, not sign-up', async () => {
    render(<AcceptInvitationForm />);

    expect(
      await screen.findByText(/we will send a new link to the address the invitation came to/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Send me a new link' })).toHaveAttribute(
      'href',
      '/forgot-password'
    );
    expect(screen.getByRole('link', { name: /^sign in$/i })).toHaveAttribute('href', '/sign-in');
    expect(screen.queryByRole('link', { name: /create a new account/i })).not.toBeInTheDocument();
    expect(document.querySelector('a[href="/sign-up"]')).toBeNull();
  });

  it('shows the same dead-link state in Polish', async () => {
    rtlRender(
      <NextIntlClientProvider locale="pl" messages={plMessages}>
        <AcceptInvitationForm />
      </NextIntlClientProvider>
    );

    expect(await screen.findByText(/poproś osobę, która Cię zaprosiła/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zaloguj się' })).toHaveAttribute('href', '/sign-in');
    expect(screen.getByText('Ten link z zaproszeniem jest nieprawidłowy')).toBeInTheDocument();
    expect(screen.queryByText('Załóż nowe konto')).not.toBeInTheDocument();
  });

  it('ignores a fragment of another flow (e.g. a magic link)', async () => {
    setHash('#access_token=tok&refresh_token=ref&type=magiclink');

    render(<AcceptInvitationForm />);

    await waitFor(() => expect(mockGetUser).toHaveBeenCalled());
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  // 1494: a student who opened the invite but never set a password is re-sent a
  // password-set (recovery) link, and /accept-invitation is the allowlisted
  // page it lands on.
  it('accepts the password-set (recovery) link sent for an abandoned invite', async () => {
    setHash('#access_token=tok&refresh_token=ref&type=recovery');

    render(<AcceptInvitationForm />);

    await waitFor(() =>
      expect(mockSetSession).toHaveBeenCalledWith({ access_token: 'tok', refresh_token: 'ref' })
    );
  });

  // The token in the mail works once. The first click signs the invitee in, so
  // the second one comes back from GoTrue with this error, for an invite and
  // for the password link (recovery) alike.
  describe('a second click on a link that was already used', () => {
    const USED_LINK =
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=';
    const signedIn = (user: Record<string, unknown> | null) =>
      mockGetUser.mockResolvedValue({ data: { user }, error: null });

    it('lets the invitee who has not chosen a password yet choose it', async () => {
      signedIn({ email: 'ola@example.com', user_metadata: { password_pending: true } });
      setHash(USED_LINK);
      render(<AcceptInvitationForm />);

      const user = userEvent.setup();
      await user.type(await screen.findByLabelText(/^create password$/i), 'Str0ngPass');
      expect(screen.queryByTestId('invite-expired')).not.toBeInTheDocument();
      expect(screen.getByTestId('invite-email')).toHaveValue('ola@example.com');
      expect(window.location.hash).toBe('');

      await user.type(screen.getByLabelText(/confirm password/i), 'Str0ngPass');
      await user.click(screen.getByRole('button', { name: /set password/i }));
      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/onboarding'));
    });

    // A shared computer: the person signed in need not be the invited one.
    it.each([
      ['somebody signed in who has a password', { user_metadata: { password_pending: false } }],
      ['somebody signed in without the flag', { user_metadata: {} }],
      ['nobody signed in', null],
    ])('%s: the invitation has expired and there is no form', async (_who, user) => {
      signedIn(user);
      setHash(USED_LINK);
      render(<AcceptInvitationForm />);

      expect(await screen.findByTestId('invite-expired')).toBeInTheDocument();
      expect(screen.queryByLabelText(/^create password$/i)).not.toBeInTheDocument();
    });

    it('says expired when it cannot find out who is signed in', async () => {
      mockGetUser.mockRejectedValue(new Error('network'));
      setHash(USED_LINK);
      render(<AcceptInvitationForm />);

      expect(await screen.findByTestId('invite-expired')).toBeInTheDocument();
    });

    it('says expired when the session check never answers', async () => {
      jest.useFakeTimers();
      try {
        mockGetUser.mockReturnValue(new Promise(() => undefined));
        setHash(USED_LINK);
        render(<AcceptInvitationForm />);
        await act(async () => {
          jest.advanceTimersByTime(HASH_SESSION_TIMEOUT_MS);
        });
      } finally {
        jest.useRealTimers();
      }
      expect(await screen.findByTestId('invite-expired')).toBeInTheDocument();
    });
  });

  describe('screen 1a', () => {
    const open = async () => {
      mockGetUser.mockResolvedValue({
        data: {
          user: { email: 'anna@example.com', user_metadata: { full_name: 'Anna Kowalska' } },
        },
        error: null,
      });
      render(<AcceptInvitationForm />);
      return screen.findByLabelText(/^create password$/i);
    };

    it('shows the steps, the title and the login read-only', async () => {
      await open();
      expect(screen.getByRole('heading', { name: /accept your invitation/i })).toBeVisible();
      expect(
        (await screen.findByTestId('accept-steps')).querySelector('[aria-current="step"]')
      ).toHaveTextContent(/1 password/i);
      const email = await screen.findByTestId('invite-email');
      expect(email).toHaveValue('anna@example.com');
      expect(email).toHaveAttribute('readonly');
    });

    it.each([
      ['a teacher', { is_teacher: true }],
      ['a teacher who is a student too', { is_teacher: true, is_student: true }],
      ['a parent', { is_student: false }],
      ['somebody whose profile cannot be read', null],
    ])('announces no further steps to %s, who has none', async (_who, profile) => {
      mockOwnProfile.mockResolvedValue({ data: profile, error: null });
      await open();
      await screen.findByTestId('invite-email');
      await waitFor(() => expect(mockOwnProfile).toHaveBeenCalled());
      await act(async () => undefined);
      expect(screen.queryByTestId('accept-steps')).not.toBeInTheDocument();
    });

    it('links to the privacy policy in a new tab, so the form is not lost', async () => {
      await open();
      const link = screen.getByRole('link', { name: 'privacy policy' });
      expect(link).toHaveAttribute('href', '/privacy');
      expect(link).toHaveAttribute('target', '_blank');
    });

    it('keeps the button off until the three requirements are met', async () => {
      const field = await open();
      const user = userEvent.setup();
      const button = screen.getByRole('button', { name: /set password/i });
      expect(button).toBeDisabled();
      await user.type(field, 'abcdefgh');
      expect(button).toBeDisabled();
      await user.type(field, '1');
      expect(button).toBeEnabled();
    });

    it('shows the rule that is broken at the password field after leaving it', async () => {
      const field = await open();
      const user = userEvent.setup();
      await user.type(field, 'abcdefgh');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await user.tab();
      await user.tab();
      expect(screen.getByRole('alert')).toHaveTextContent(/at least one number/i);
      expect(field).toHaveAttribute('aria-invalid', 'true');
    });

    it('ticks the password rules live', async () => {
      const field = await open();
      const user = userEvent.setup();
      const met = () => document.querySelectorAll('li[data-met="true"]').length;
      expect(met()).toBe(0);
      await user.type(field, 'abcdefgh');
      expect(met()).toBe(2);
      await user.type(field, '1');
      expect(met()).toBe(3);
    });

    it('toggles password visibility', async () => {
      const field = await open();
      const user = userEvent.setup();
      expect(field).toHaveAttribute('type', 'password');
      await user.click(screen.getAllByRole('button', { name: /show/i })[0]);
      expect(field).toHaveAttribute('type', 'text');
    });

    it('flags different passwords at the field and does not save', async () => {
      const field = await open();
      const user = userEvent.setup();
      await user.type(field, 'Str0ngPass');
      await user.type(screen.getByLabelText(/confirm password/i), 'Str0ngPas');
      await user.click(screen.getByRole('button', { name: /set password/i }));
      expect(screen.getByRole('alert')).toHaveTextContent(/passwords don't match/i);
      expect(mockUpdateUser).not.toHaveBeenCalled();
      await user.type(screen.getByLabelText(/confirm password/i), 's');
      expect(screen.getByText(/passwords match/i)).toBeInTheDocument();
    });

    it('locks the fields and shows progress while saving', async () => {
      mockUpdateUser.mockReturnValue(new Promise(() => undefined));
      const field = await open();
      const user = userEvent.setup();
      await user.type(field, 'Str0ngPass');
      await user.type(screen.getByLabelText(/confirm password/i), 'Str0ngPass');
      await user.click(screen.getByRole('button', { name: /set password/i }));
      expect(await screen.findByRole('button', { name: /saving your password/i })).toBeDisabled();
      expect(field).toBeDisabled();
    });

    const submitWith = async (message: string) => {
      mockUpdateUser.mockResolvedValue({ error: { message } });
      const field = await open();
      const user = userEvent.setup();
      await user.type(field, 'Str0ngPass');
      await user.type(screen.getByLabelText(/confirm password/i), 'Str0ngPass');
      await user.click(screen.getByRole('button', { name: /set password/i }));
    };

    it('replaces a raw GoTrue message with one sentence and keeps the form usable', async () => {
      await submitWith('Password update requires reauthentication.');
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Could not set the password. Please try again.'
      );
      expect(screen.queryByText(/reauthentication/i)).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: /set password/i })).toBeEnabled();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('says why a password was refused when trying it again cannot work', async () => {
      await submitWith('Password cannot be longer than 72 characters');
      expect(await screen.findByRole('alert')).toHaveTextContent('Use at most 72 characters');
    });

    it('translates a known auth message instead of the generic one', async () => {
      await submitWith('Too many password attempts. Please try again in 5 minutes.');
      expect(await screen.findByRole('alert')).not.toHaveTextContent(/could not set/i);
    });
  });

  describe('language of the new account', () => {
    const submit = async () => {
      setHash('#access_token=tok&refresh_token=ref&type=invite');
      const user = userEvent.setup();
      render(<AcceptInvitationForm />);
      await user.type(await screen.findByLabelText(/^create password$/i), 'Str0ng!Passw0rd');
      await user.type(screen.getByLabelText(/confirm password/i), 'Str0ng!Passw0rd');
      await user.click(screen.getByRole('button', { name: /set password/i }));
    };

    // The invite marked the account password_pending; saving the password
    // clears it, or the dashboard would send the student back here (#3732).
    it('clears the pending-password flag together with the password', async () => {
      await submit();

      await waitFor(() =>
        expect(mockUpdateUser).toHaveBeenCalledWith(
          expect.objectContaining({ data: { password_pending: false } })
        )
      );
    });

    // profiles.locale defaults to 'en' and outranks the browser language, so
    // without this write an invited student got the app in English whatever
    // language the invitation page was shown in (#1176).
    it('saves the language the invitation was read in, then goes to onboarding', async () => {
      await submit();

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/onboarding'));
      expect(mockUpdateLocale).toHaveBeenCalledWith('en');
      expect(mockUpdateLocale.mock.invocationCallOrder[0]).toBeLessThan(
        mockPush.mock.invocationCallOrder[0]
      );
    });

    it('still completes the claim when saving the language fails', async () => {
      mockUpdateLocale.mockRejectedValue(new Error('network'));

      await submit();

      await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/onboarding'));
    });

    it('does not touch the language when the password is rejected', async () => {
      mockUpdateUser.mockResolvedValue({ error: { message: 'weak' } });

      await submit();

      expect(await screen.findByText(/could not set the password/i)).toBeInTheDocument();
      expect(mockUpdateLocale).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });
  });
});
