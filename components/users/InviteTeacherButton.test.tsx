import { fireEvent, screen, waitFor } from '@testing-library/react';

import { renderPolish, renderWithIntl } from '@/lib/testing/intl-test-utils';

import { InviteTeacherButton } from './InviteTeacherButton';

const mockInviteUser = jest.fn();
jest.mock('@/app/dashboard/actions', () => ({
  inviteUser: (...args: unknown[]) => mockInviteUser(...args),
}));

const field = (name: string) => screen.getByTestId(`invite-teacher-${name}`);
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

const invite = (name = 'Ann Lee', email = 'ann@example.com') => {
  fireEvent.click(field('open'));
  type('name', name);
  type('email', email);
  fireEvent.click(field('send'));
};

describe('InviteTeacherButton', () => {
  beforeEach(() => jest.clearAllMocks());

  it('invites the address as a teacher and shows the sent state', async () => {
    mockInviteUser.mockResolvedValue({ success: true, userId: 'u1', isMailSent: true });
    renderWithIntl(<InviteTeacherButton />);
    fireEvent.click(field('open'));
    expect(field('send')).toBeDisabled();
    type('name', 'Ann Lee');
    type('email', 'ann@example.com');
    fireEvent.click(field('send'));

    expect(await screen.findByRole('status')).toHaveTextContent('Invitation sent');
    expect(mockInviteUser).toHaveBeenCalledWith('ann@example.com', 'Ann Lee', 'teacher');
  });

  it('does not say "sent" when the person had an account and got no mail', async () => {
    mockInviteUser.mockResolvedValue({ success: true, userId: 'u1', isMailSent: false });
    renderPolish(<InviteTeacherButton />);
    invite();

    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Ta osoba ma już konto i rolę nauczyciela.');
    expect(status).not.toHaveTextContent('wysłane');
  });

  it('invites the next person without a page refresh, from an empty form', async () => {
    mockInviteUser.mockResolvedValue({ success: true, userId: 'u1', isMailSent: true });
    renderWithIntl(<InviteTeacherButton />);
    invite();
    await screen.findByRole('status');

    fireEvent.click(field('open'));
    expect(screen.queryByRole('status')).toBeNull();
    expect(field('name')).toHaveValue('');
    expect(field('email')).toHaveValue('');
  });

  it.each([
    ['mailNotSent', 'Could not send the invite'],
    ['roleSavedMailNotSent', 'This person has the teacher role, but the email was not sent.'],
    ['roleNotSaved', 'The invitation is out. Check in the person’s profile'],
  ])('says what went wrong (%s) and stays open', async (error, text) => {
    mockInviteUser.mockResolvedValue({ success: false, error });
    renderWithIntl(<InviteTeacherButton />);
    invite();

    expect(await screen.findByRole('alert')).toHaveTextContent(text);
    expect(screen.queryByRole('status')).toBeNull();
    await waitFor(() => expect(field('send')).toBeEnabled());
  });

  // In production Next replaces the text of a thrown error with a digest.
  it('shows its own sentence for a thrown error, not the raw text', async () => {
    mockInviteUser.mockRejectedValue(new Error('An error occurred in the Server Components'));
    renderWithIntl(<InviteTeacherButton />);
    invite();

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not send the invite');
    expect(screen.queryByText(/Server Components/)).toBeNull();
  });
});
