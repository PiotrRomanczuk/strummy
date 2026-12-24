import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';

import { StudentParentCard } from './StudentDetail.Parent';

const mockInvite = jest.fn();
jest.mock('@/app/actions/parent-link', () => ({
  inviteParent: (...args: unknown[]) => mockInvite(...args),
  resendParentInvite: jest.fn(),
  unlinkParent: jest.fn(),
}));
jest.mock('@/hooks/useIsHydrated', () => ({ useIsHydrated: () => true }));
jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ refresh: jest.fn() }) }));

const EMPTY = { linked: null, suggestedName: 'Ewa Nowak', suggestedEmail: 'ewa@example.com' };

const openAndSubmit = () => {
  render(<StudentParentCard studentId="s1" parent={EMPTY} />);
  fireEvent.click(screen.getByRole('button', { name: 'parentAdd' }));
  fireEvent.click(screen.getByRole('button', { name: 'parentInvite' }));
};

beforeEach(() => jest.clearAllMocks());

describe('StudentParentCard', () => {
  it('stays collapsed to one row until "Add" is pressed', () => {
    render(<StudentParentCard studentId="s1" parent={EMPTY} />);
    expect(screen.getByText('parentRowHint')).toBeInTheDocument();
    expect(screen.queryByLabelText('parentEmailLabel')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'parentAdd' }));
    expect(screen.getByLabelText('parentEmailLabel')).toHaveValue('ewa@example.com');
  });

  it.each([
    ['This email belongs to a student or a teacher', 'parentErrorTaken'],
    ["This is the student's own email", 'parentErrorOwnEmail'],
    ['Invalid name or email', 'parentErrorInvalid'],
    ['This account is deactivated. Activate it first.', 'inviteErrorDeactivated'],
  ])('puts "%s" under the field', async (error, key) => {
    mockInvite.mockResolvedValue({ error });
    openAndSubmit();
    const message = await screen.findByText(key);
    expect(message).toHaveAttribute('role', 'alert');
    expect(screen.getByLabelText('parentEmailLabel')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows a generic failure as a message of its own', async () => {
    mockInvite.mockResolvedValue({ error: 'boom' });
    openAndSubmit();
    expect(await screen.findByText('parentErrorGeneric')).toHaveAttribute('role', 'alert');
    expect(screen.getByLabelText('parentEmailLabel')).not.toHaveAttribute('aria-invalid');
  });

  it('shows the linked parent with the re-send and unlink actions', async () => {
    const parent = {
      linked: { id: 'p1', name: 'Ewa Nowak', email: 'ewa@example.com', status: 'invited' as const },
      suggestedName: null,
      suggestedEmail: null,
    };
    render(<StudentParentCard studentId="s1" parent={parent} />);
    expect(screen.getByText('Ewa Nowak')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'parentResend' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'parentUnlink' })).toBeEnabled());
  });
});
