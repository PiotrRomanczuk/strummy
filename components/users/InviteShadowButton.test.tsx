import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderPolish } from '@/lib/testing/intl-test-utils';
import { InviteShadowButton } from './InviteShadowButton';

const mockInviteShadowUser = jest.fn();
jest.mock('@/app/dashboard/actions', () => ({
  inviteShadowUser: (...args: unknown[]) => mockInviteShadowUser(...args),
}));

const open = (defaultEmail: string | null) => {
  renderPolish(<InviteShadowButton userId="student-1" defaultEmail={defaultEmail} />);
  fireEvent.click(screen.getByTestId('invite-shadow-open'));
  return screen.getByTestId('invite-shadow-email') as HTMLInputElement;
};
const send = () => fireEvent.click(screen.getByTestId('invite-shadow-send'));

beforeEach(() => jest.resetAllMocks());

describe('InviteShadowButton', () => {
  it('opens with the stored address, or empty when there is none', () => {
    expect(open('ola@example.com')).toHaveValue('ola@example.com');
  });

  it('starts empty for a student added without an address', () => {
    expect(open(null)).toHaveValue('');
  });

  it('invites at the address the teacher typed, not the stored one', async () => {
    mockInviteShadowUser.mockResolvedValue({ success: true, delivery: 'invite' });
    fireEvent.change(open('old@example.com'), { target: { value: 'new@example.com' } });
    send();

    expect(await screen.findByTestId('invite-shadow-sent')).toBeInTheDocument();
    expect(mockInviteShadowUser).toHaveBeenCalledWith('student-1', 'new@example.com');
    expect(screen.queryByTestId('invite-shadow-email')).not.toBeInTheDocument();
  });

  it.each([
    [
      'it cannot be sent',
      () => Promise.reject(new Error('Failed to send invite: smtp down')),
      'Nie udało się wysłać zaproszenia',
    ],
    [
      'somebody else has the address',
      () => Promise.resolve({ success: false, error: 'addressTaken' }),
      'Ten adres ma już ktoś inny w Strummy. Podaj inny adres.',
    ],
  ])(
    'keeps the typed address and says so when %s; the next try goes through',
    async (_why, answer, text) => {
      mockInviteShadowUser.mockImplementationOnce(answer);
      fireEvent.change(open(null), { target: { value: 'new@example.com' } });
      send();

      expect(await screen.findByTestId('invite-shadow-error')).toHaveTextContent(text);
      expect(screen.getByTestId('invite-shadow-email')).toHaveValue('new@example.com');
      expect(screen.queryByTestId('invite-shadow-sent')).not.toBeInTheDocument();

      mockInviteShadowUser.mockResolvedValueOnce({ success: true, delivery: 'invite' });
      await waitFor(() => expect(screen.getByTestId('invite-shadow-send')).toBeEnabled());
      send();
      expect(await screen.findByTestId('invite-shadow-sent')).toBeInTheDocument();
    }
  );

  it('sends one mail for a double click', async () => {
    let finish: (value: unknown) => void = () => undefined;
    mockInviteShadowUser.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    open('ola@example.com');
    send();
    await waitFor(() => expect(screen.getByTestId('invite-shadow-send')).toBeDisabled());
    send();
    await act(async () => finish({ success: true, delivery: 'invite' }));

    expect(await screen.findByTestId('invite-shadow-sent')).toBeInTheDocument();
    expect(mockInviteShadowUser).toHaveBeenCalledTimes(1);
  });
});
