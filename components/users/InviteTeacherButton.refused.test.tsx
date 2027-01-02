import { fireEvent, screen, waitFor } from '@testing-library/react';

import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';

import { InviteTeacherButton } from './InviteTeacherButton';

const mockInviteUser = jest.fn();
jest.mock('@/app/dashboard/actions', () => ({
  inviteUser: (...args: unknown[]) => mockInviteUser(...args),
}));

const fillIn = () => {
  fireEvent.click(screen.getByTestId('invite-teacher-open'));
  const type = (field: string, value: string) =>
    fireEvent.change(screen.getByTestId(`invite-teacher-${field}`), { target: { value } });
  type('name', 'Anna Nowak');
  type('email', 'anna@example.com');
};
/** The button is off while a request runs, a moment longer than the message takes to show. */
const send = async () => {
  await waitFor(() => expect(screen.getByTestId('invite-teacher-send')).toBeEnabled());
  fireEvent.click(screen.getByTestId('invite-teacher-send'));
};

describe('InviteTeacherButton, a deactivated person', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    ['Polish', renderPolish, 'To konto jest dezaktywowane. Najpierw je aktywuj.'],
    ['English', renderWithIntl, 'This account is deactivated. Activate it first.'],
  ])('says what to do in %s and does not claim the teacher was invited', async (_l, show, text) => {
    mockInviteUser.mockResolvedValue({ success: false, error: 'accountDeactivated' });
    show(<InviteTeacherButton />);
    fillIn();
    await send();

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByTestId('invite-teacher-sent')).toBeNull();
    // Nothing typed is lost: once the account is active, the same invite goes out.
    expect(screen.getByTestId('invite-teacher-email')).toHaveValue('anna@example.com');

    mockInviteUser.mockResolvedValue({ success: true, userId: 'u1', isMailSent: true });
    await send();
    await waitFor(() => expect(screen.getByTestId('invite-teacher-sent')).toBeInTheDocument());
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
