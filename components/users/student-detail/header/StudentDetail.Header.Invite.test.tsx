/**
 * The student card header by state of the account: who gets "Resend invite",
 * and what archive / restore / delete send. The set of actions per viewer is in
 * StudentDetail.Header.test.tsx.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { StudentProfile } from '@/lib/services/student-detail-queries';
import { renderServerTree as render } from '@/lib/testing/intl-test-utils';

import { HeaderActions } from './StudentDetail.Header.Actions';

const mockPush = jest.fn();
const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

const mockSendUserInvite = jest.fn();
const mockInviteShadowUser = jest.fn();
const mockDeleteShadowUser = jest.fn();
jest.mock('@/app/dashboard/actions', () => ({
  sendUserInvite: (...args: unknown[]) => mockSendUserInvite(...args),
  inviteShadowUser: (...args: unknown[]) => mockInviteShadowUser(...args),
  deleteShadowUser: (...args: unknown[]) => mockDeleteShadowUser(...args),
}));

const profile = (overrides: Partial<StudentProfile> = {}): StudentProfile => ({
  id: 'student-1',
  fullName: 'Ola Nowak',
  email: 'ola@example.com',
  createdAt: '2026-01-15T12:00:00Z',
  isShadow: false,
  inviteEmail: null,
  hasSignedIn: true,
  phone: null,
  instrument: null,
  skillLevel: null,
  avatarColor: null,
  startDate: null,
  studentStatus: 'active',
  ...overrides,
});

const show = (overrides: Partial<StudentProfile> = {}, isAnonymized = false) =>
  render(
    <HeaderActions
      profile={profile(overrides)}
      isAtRisk={false}
      canEdit
      canEditProfile
      isAnonymized={isAnonymized}
    />
  );
// The end of the name: on a phone the button carries a short label as well.
const resend = () => screen.queryByRole('button', { name: /Resend invite →$/ });

// Keyboard and plain clicks: see StudentDetail.Header.test.tsx.
const openMenu = async () => {
  const trigger = screen.getByTestId('header-more');
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'Enter' });
  await screen.findByRole('menu');
};
const choose = (name: string) => fireEvent.click(screen.getByRole('menuitem', { name }));

const fetchMock = jest.fn();
const realFetch = global.fetch;
beforeEach(() => {
  jest.resetAllMocks();
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

describe('student card header: "Resend invite"', () => {
  it('goes to a student who has an account and has never signed in', async () => {
    mockSendUserInvite.mockResolvedValue({ success: true, delivery: 'invite' });
    await show({ hasSignedIn: false });
    fireEvent.click(resend()!);

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('✓ Sent'));
    expect(mockSendUserInvite).toHaveBeenCalledWith('student-1');
    // That one writes the address, which an account does not allow.
    expect(mockInviteShadowUser).not.toHaveBeenCalled();
  });

  it.each<[string, Partial<StudentProfile>, boolean]>([
    ['has signed in', { hasSignedIn: true }, false],
    ['has no address', { hasSignedIn: false, email: null }, false],
    ['has no account yet (gets "Invite" instead)', { hasSignedIn: false, isShadow: true }, false],
    ['was anonymised', { hasSignedIn: false }, true],
  ])('is not offered for a student who %s', async (_who, overrides, isAnonymized) => {
    await show(overrides, isAnonymized);
    expect(resend()).not.toBeInTheDocument();
    expect(Boolean(screen.queryByTestId('invite-shadow-open'))).toBe(
      Boolean(overrides.isShadow) && !isAnonymized
    );
  });
});

describe('student card header: archive, restore, delete', () => {
  it('archives only after the confirmation, then refreshes the card', async () => {
    fetchMock.mockResolvedValue({ ok: true });
    await show();
    await openMenu();
    choose('Archive');
    const dialog = await screen.findByRole('alertdialog');
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive' }));
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/users/student-1', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ studentStatus: 'archived' }),
    });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('keeps the dialog open with the reason when archiving fails', async () => {
    fetchMock.mockResolvedValue({ ok: false });
    await show();
    await openMenu();
    choose('Archive');
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Archive' }));

    expect(await within(dialog).findByText('Could not save. Try again.')).toBeInTheDocument();
    expect(mockRefresh).not.toHaveBeenCalled();
  });

  it('restores an archived student without a question and shows a failure under the menu', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true });
    await show({ studentStatus: 'archived' });
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Archive' })).not.toBeInTheDocument();
    choose('Restore');
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save. Try again.');
    expect(mockRefresh).not.toHaveBeenCalled();

    await openMenu();
    choose('Restore');
    await waitFor(() => expect(mockRefresh).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/users/student-1',
      expect.objectContaining({ body: JSON.stringify({ studentStatus: 'active' }) })
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stays on the card and says so when the profile cannot be deleted', async () => {
    mockDeleteShadowUser.mockRejectedValue(new Error('You can only manage your own students'));
    await show({ isShadow: true, email: null });
    await openMenu();
    choose('Delete profile');
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByTestId('delete-shadow-confirm'));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/^Failed to delete$/);
    await waitFor(() => expect(within(dialog).getByTestId('delete-shadow-confirm')).toBeEnabled());
    expect(mockPush).not.toHaveBeenCalled();
  });
});
