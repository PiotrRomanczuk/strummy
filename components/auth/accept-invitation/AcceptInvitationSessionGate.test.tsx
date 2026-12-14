/**
 * 1496: an invite link opened where someone else is signed in (the teacher's
 * laptop) used to redirect to that person's dashboard and lose the invite.
 */
import { screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { renderWithIntl } from '@/lib/testing/intl-test-utils';
import { AcceptInvitationSessionGate } from './AcceptInvitationSessionGate';

const mockReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), refresh: jest.fn() }),
}));

const mockSignOut = jest.fn(() => Promise.resolve({ error: null }));
jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signOut: mockSignOut } }),
}));

jest.mock('@/components/auth/accept-invitation/AcceptInvitationForm', () => ({
  __esModule: true,
  default: () => <div data-testid="accept-form">form</div>,
}));

const setHash = (hash: string) =>
  window.history.replaceState(null, '', `/accept-invitation${hash}`);

beforeEach(() => {
  jest.clearAllMocks();
  setHash('');
});

describe('AcceptInvitationSessionGate', () => {
  it('asks the signed-in person to sign out when the link carries an invite', async () => {
    setHash('#access_token=a&refresh_token=r&type=invite');
    renderWithIntl(<AcceptInvitationSessionGate email="teacher@example.com" />);

    expect(await screen.findByTestId('accept-invite-session-conflict')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'This invitation is for another account' })
    ).toBeVisible();
    expect(screen.getByText('On this device you are signed in as:')).toBeVisible();
    expect(screen.getByTestId('session-gate-email')).toHaveTextContent('teacher@example.com');
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByTestId('accept-form')).not.toBeInTheDocument();
  });

  it('signs out only this device and hands the untouched link to the form', async () => {
    setHash('#access_token=a&refresh_token=r&type=invite');
    renderWithIntl(<AcceptInvitationSessionGate email="teacher@example.com" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out and continue' }));

    expect(await screen.findByTestId('accept-form')).toBeInTheDocument();
    expect(mockSignOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(window.location.hash).toContain('access_token=a');
  });

  it('treats a password-set (recovery) link the same way', async () => {
    setHash('#access_token=a&refresh_token=r&type=recovery');
    renderWithIntl(<AcceptInvitationSessionGate email="teacher@example.com" />);
    expect(await screen.findByRole('button', { name: 'Sign out and continue' })).toBeVisible();
  });

  it('keeps the old behaviour without invite tokens: straight to the dashboard', async () => {
    renderWithIntl(<AcceptInvitationSessionGate email="student@example.com" />);
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/dashboard'));
    expect(screen.queryByRole('button', { name: 'Sign out and continue' })).not.toBeInTheDocument();
  });

  it('lets the signed-in person keep their session', async () => {
    setHash('#access_token=a&refresh_token=r&type=invite');
    renderWithIntl(<AcceptInvitationSessionGate email="teacher@example.com" />);
    fireEvent.click(await screen.findByRole('button', { name: 'Back to my dashboard' }));
    expect(mockReplace).toHaveBeenCalledWith('/dashboard');
    expect(mockSignOut).not.toHaveBeenCalled();
  });
});
