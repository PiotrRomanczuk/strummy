import { render as rtlRender, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { renderWithIntl as render } from '@/lib/testing/intl-test-utils';
import plMessages from '@/messages/pl.json';
import '@testing-library/jest-dom';
import AcceptInvitationForm from '@/components/auth/AcceptInvitationForm';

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

jest.mock('@/lib/supabase/client', () => ({
  createClient: jest.fn(() => ({
    auth: {
      setSession: mockSetSession,
      getUser: mockGetUser,
      updateUser: mockUpdateUser,
    },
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
  });

  afterEach(() => setHash(''));

  it('shows a verifying state before the session is resolved', async () => {
    setHash('#access_token=tok&refresh_token=ref&type=invite');

    render(<AcceptInvitationForm />);

    expect(screen.getByText(/verifying your invite/i)).toBeInTheDocument();

    // Let the pending setSession settle inside act(), so the transition out of
    // the loading phase is not an update outside the test's control.
    expect(await screen.findByLabelText(/^password$/i)).toBeInTheDocument();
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
    expect(await screen.findByLabelText(/^password$/i)).toBeInTheDocument();
  });

  it('accepts an existing cookie session with no fragment', async () => {
    mockGetUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null });

    render(<AcceptInvitationForm />);

    expect(await screen.findByLabelText(/^password$/i)).toBeInTheDocument();
    expect(mockSetSession).not.toHaveBeenCalled();
  });

  it('reports an expired invite instead of showing the form', async () => {
    setHash('#error=access_denied&error_code=otp_expired&error_description=Email+link+expired');

    render(<AcceptInvitationForm />);

    expect(await screen.findByTestId('invite-expired')).toBeInTheDocument();
    expect(screen.getByText(/invitation links work for a limited time/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^password$/i)).not.toBeInTheDocument();
  });

  it('reports an invalid invite when there is no token and no session', async () => {
    render(<AcceptInvitationForm />);

    expect(await screen.findByTestId('invite-invalid')).toBeInTheDocument();
    expect(screen.getByText(/this link does not work/i)).toBeInTheDocument();
  });

  it('sends a student with a dead link to their teacher and to sign-in, not to sign-up', async () => {
    render(<AcceptInvitationForm />);

    expect(
      await screen.findByText(/ask your teacher to send you a new invitation/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /already have a password/i })).toHaveAttribute(
      'href',
      '/sign-in'
    );
    expect(screen.queryByRole('link', { name: /create a new account/i })).not.toBeInTheDocument();
    expect(document.querySelector('a[href="/sign-up"]')).toBeNull();
  });

  it('shows the same dead-link state in Polish', async () => {
    rtlRender(
      <NextIntlClientProvider locale="pl" messages={plMessages}>
        <AcceptInvitationForm />
      </NextIntlClientProvider>
    );

    expect(
      await screen.findByText(/Poproś nauczyciela o wysłanie nowego zaproszenia/)
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Mam już hasło/ })).toHaveAttribute('href', '/sign-in');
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

  describe('screen 1a', () => {
    const open = async () => {
      mockGetUser.mockResolvedValue({
        data: {
          user: { email: 'anna@example.com', user_metadata: { full_name: 'Anna Kowalska' } },
        },
        error: null,
      });
      render(<AcceptInvitationForm />);
      return screen.findByLabelText(/^password$/i);
    };

    it('greets the invitee by first name and shows the login read-only', async () => {
      await open();
      expect(await screen.findByRole('heading', { name: /welcome, anna/i })).toBeInTheDocument();
      expect(await screen.findByTestId('invite-email')).toHaveTextContent('anna@example.com');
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
      expect(screen.getByRole('alert')).toHaveTextContent(/passwords differ/i);
      await user.click(screen.getByRole('button', { name: /set password/i }));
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
      expect(field).toHaveAttribute('readonly');
    });
  });

  describe('language of the new account', () => {
    const submit = async () => {
      setHash('#access_token=tok&refresh_token=ref&type=invite');
      const user = userEvent.setup();
      render(<AcceptInvitationForm />);
      await user.type(await screen.findByLabelText(/^password$/i), 'Str0ng!Passw0rd');
      await user.type(screen.getByLabelText(/confirm password/i), 'Str0ng!Passw0rd');
      await user.click(screen.getByRole('button', { name: /set password/i }));
    };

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

      expect(await screen.findByText('weak')).toBeInTheDocument();
      expect(mockUpdateLocale).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });
  });
});
