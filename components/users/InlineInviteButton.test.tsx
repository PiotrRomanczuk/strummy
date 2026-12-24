import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { InlineInviteButton } from './InlineInviteButton';

const mockInviteShadowUser = jest.fn();
const mockSendUserInvite = jest.fn();
jest.mock('@/app/dashboard/actions', () => ({
  inviteShadowUser: (...args: unknown[]) => mockInviteShadowUser(...args),
  sendUserInvite: (...args: unknown[]) => mockSendUserInvite(...args),
}));

const invite = () => screen.getByRole('button', { name: 'Zaproś →' });
const resend = () => screen.getByRole('button', { name: 'Wyślij ponownie →' });

beforeEach(() => jest.resetAllMocks());

describe('InlineInviteButton', () => {
  it('invites a student without an account at the address on the row', async () => {
    mockInviteShadowUser.mockResolvedValue({ success: true, delivery: 'invite' });
    renderPolish(<InlineInviteButton userId="student-1" inviteEmail="ola@example.com" />);
    fireEvent.click(invite());

    expect(await screen.findByRole('status')).toHaveTextContent('✓ Wysłano');
    expect(mockInviteShadowUser).toHaveBeenCalledWith('student-1', 'ola@example.com');
    expect(mockSendUserInvite).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  // inviteShadowUser writes invite_email, which the database refuses on a
  // profile that already has an account.
  it('re-sends to an invited student without writing the address again', async () => {
    mockSendUserInvite.mockResolvedValue({ success: true, delivery: 'invite' });
    renderPolish(<InlineInviteButton userId="student-1" inviteEmail="ola@example.com" isResend />);
    fireEvent.click(resend());

    expect(await screen.findByRole('status')).toHaveTextContent('✓ Wysłano');
    expect(mockSendUserInvite).toHaveBeenCalledWith('student-1');
    expect(mockInviteShadowUser).not.toHaveBeenCalled();
  });

  it('says that a password link went out to a student who had opened the invite', async () => {
    mockSendUserInvite.mockResolvedValue({ success: true, delivery: 'password-link' });
    renderPolish(<InlineInviteButton userId="student-1" inviteEmail="ola@example.com" isResend />);
    fireEvent.click(resend());

    expect(await screen.findByRole('status')).toHaveTextContent('Wysłano link do hasła');
  });

  it('says in Polish that it failed, never "sent", and works on the next click', async () => {
    mockInviteShadowUser.mockRejectedValueOnce(new Error('Failed to send invite: smtp down'));
    renderPolish(<InlineInviteButton userId="student-1" inviteEmail="ola@example.com" />);
    fireEvent.click(invite());

    // Not the thrown text: production replaces it with one for developers.
    expect(await screen.findByRole('alert')).toHaveTextContent(/^Nie udało się wysłać$/);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    mockInviteShadowUser.mockResolvedValueOnce({ success: true, delivery: 'invite' });
    fireEvent.click(await screen.findByRole('button', { name: 'Zaproś →' }));
    expect(await screen.findByRole('status')).toHaveTextContent('✓ Wysłano');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  // The action answers here instead of throwing, so an answer is not yet "sent".
  it('says that somebody else has the address', async () => {
    mockInviteShadowUser.mockResolvedValue({ success: false, error: 'addressTaken' });
    renderPolish(<InlineInviteButton userId="student-1" inviteEmail="taken@example.com" />);
    fireEvent.click(invite());

    expect(await screen.findByRole('alert')).toHaveTextContent('ma już ktoś inny w Strummy');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('sends one mail for a double click', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockInviteShadowUser.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderPolish(<InlineInviteButton userId="student-1" inviteEmail="ola@example.com" />);
    fireEvent.click(invite());

    const busy = await screen.findByRole('button', { name: 'Wysyłanie…' });
    expect(busy).toBeDisabled();
    fireEvent.click(busy);
    await act(async () => finish({ success: true, delivery: 'invite' }));

    await waitFor(() => expect(screen.getByRole('status')).toBeInTheDocument());
    expect(mockInviteShadowUser).toHaveBeenCalledTimes(1);
  });
});
