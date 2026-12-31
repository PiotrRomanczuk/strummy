/**
 * Component tests: student card header (design v2 1a / 1b menu / 1e)
 *
 * The action set per viewer: admin, teacher, a viewer without staff rights
 * (a student looking at their own card must see no staff action at all) and a
 * profile without an account.
 *
 * @see components/users/StudentDetail.Header.tsx
 */

import React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';

import type { StudentProfile } from '@/lib/services/student-detail-queries';
import type { StudentHealth } from '@/lib/services/student-health.helpers';
import { renderServerTree as render } from '@/lib/testing/intl-test-utils';

import { StudentDetailHeader, type StudentHeaderStats } from './StudentDetail.Header';

const mockPush = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: jest.fn(() => ({ refresh: jest.fn(), push: mockPush })),
}));

const mockInviteShadowUser = jest.fn();
const mockDeleteShadowUser = jest.fn();
jest.mock('@/app/dashboard/actions', () => ({
  inviteShadowUser: (...args: unknown[]) => mockInviteShadowUser(...args),
  deleteShadowUser: (...args: unknown[]) => mockDeleteShadowUser(...args),
  sendUserInvite: jest.fn(),
}));

jest.mock('@/lib/config/features', () => ({ SHOW_PRACTICE_FEATURES: false }));

const profile = (overrides: Partial<StudentProfile> = {}): StudentProfile => ({
  id: 'student-1',
  fullName: 'Jamie Fret',
  email: 'jamie@example.com',
  createdAt: '2026-01-15T12:00:00Z',
  isShadow: false,
  inviteEmail: null,
  hasSignedIn: true,
  phone: null,
  instrument: null,
  skillLevel: null,
  avatarColor: null,
  startDate: null,
  ...overrides,
});

const HEALTH: StudentHealth = { status: 'on_track', daysSincePractice: 2, lastPracticedAt: null };

const STATS: StudentHeaderStats = {
  streak: 3,
  daysSincePractice: 2,
  attendance: 92,
  attended: 25,
  repertoire: 8,
  lessonsCompleted: 23,
};

type Role = { canEdit?: boolean; canEditProfile?: boolean; canSeeAccount?: boolean };

const renderHeader = (p: StudentProfile, role: Role = {}) =>
  render(
    <StudentDetailHeader
      profile={p}
      preferences={null}
      health={HEALTH}
      stats={STATS}
      canEdit={role.canEdit}
      canEditProfile={role.canEditProfile}
      canSeeAccount={role.canSeeAccount}
    />
  );

// Opens the Radix menu with the keyboard: a synthetic pointer click through
// user-event timed out under load in CI-sized runs.
const openMenu = async () => {
  const user = userEvent.setup({ pointerEventsCheck: 0 });
  const trigger = screen.getByRole('button', { name: /^More/ });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'Enter' });
  await screen.findByRole('menu');
  return user;
};

beforeEach(() => {
  mockPush.mockReset();
  mockInviteShadowUser.mockReset();
  mockDeleteShadowUser.mockReset();
});

describe('StudentDetailHeader actions', () => {
  it('gives an admin the primary action, Message and the full menu, Edit included', async () => {
    await renderHeader(profile(), { canEdit: true, canEditProfile: true });
    expect(screen.getByRole('link', { name: 'Schedule lesson' })).toHaveAttribute(
      'href',
      '/dashboard/lessons/new?studentId=student-1'
    );
    expect(screen.getByRole('link', { name: 'Message' })).toHaveAttribute(
      'href',
      'mailto:jamie@example.com'
    );
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Import songs' })).toHaveAttribute(
      'href',
      '/dashboard/users/student-1/import'
    );
    expect(screen.getByRole('menuitem', { name: 'Chord map' })).toHaveAttribute(
      'href',
      '/dashboard/users/student-1/chord-map'
    );
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/dashboard/users/student-1/edit'
    );
    expect(screen.getByRole('menuitem', { name: 'Archive' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Delete profile' })).not.toBeInTheDocument();
  });

  it('downloads the export of a student for whoever may edit them', async () => {
    const { unmount } = await renderHeader(profile(), { canEdit: true, canEditProfile: true });
    await openMenu();
    for (const [name, format] of [
      ['Download report (PDF)', 'pdf'],
      ['Download data (Excel)', 'xlsx'],
    ]) {
      expect(screen.getByRole('menuitem', { name })).toHaveAttribute(
        'href',
        `/api/exports/student/student-1?format=${format}`
      );
    }
    unmount();
    await renderHeader(profile(), { canEdit: true, canEditProfile: false });
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: /^Download/ })).not.toBeInTheDocument();
  });

  it('links the sign-in account for an admin only', async () => {
    const { unmount } = await renderHeader(profile(), { canEdit: true, canSeeAccount: true });
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Account' })).toHaveAttribute(
      'href',
      '/dashboard/users/student-1/account'
    );
    unmount();
    await renderHeader(profile(), { canEdit: true, canEditProfile: true });
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Account' })).not.toBeInTheDocument();
  });

  it('gives a teacher who teaches the student Edit too (#1178)', async () => {
    await renderHeader(profile(), { canEdit: true, canEditProfile: true });
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Import songs' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Chord map' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/dashboard/users/student-1/edit'
    );
  });

  it('hides Edit and Archive from a teacher who does not teach this student', async () => {
    await renderHeader(profile(), { canEdit: true, canEditProfile: false });
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Archive' })).not.toBeInTheDocument();
  });

  it('shows a viewer without staff rights no action at all', async () => {
    await renderHeader(profile(), { canEdit: false, canEditProfile: true });
    expect(screen.getByRole('heading', { level: 1, name: /Jamie Fret/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Schedule lesson' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Message' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^More/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('invite-shadow-open')).not.toBeInTheDocument();
  });

  it('omits Message when the student has no e-mail', async () => {
    await renderHeader(profile({ email: null }), { canEdit: true });
    expect(screen.queryByRole('link', { name: 'Message' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Schedule lesson' })).toBeInTheDocument();
  });
});

describe('StudentDetailHeader — profile without an account (1e)', () => {
  const shadow = () => profile({ isShadow: true, email: null, inviteEmail: 'invite@example.com' });

  it('makes the invite the primary action and explains it in a strip', async () => {
    await renderHeader(shadow(), { canEdit: true, canEditProfile: true });
    expect(screen.getByTestId('invite-shadow-open')).toHaveTextContent('Invite to Strummy');
    expect(screen.queryByRole('link', { name: 'Schedule lesson' })).not.toBeInTheDocument();
    expect(screen.getByTestId('student-shadow-info')).toHaveTextContent(
      'Jamie has no account yet.'
    );
    expect(screen.getByText('Unclaimed')).toBeInTheDocument();
  });

  it('shows "✓ Sent" once the invite went out', async () => {
    mockInviteShadowUser.mockResolvedValue(undefined);
    await renderHeader(shadow(), { canEdit: true });
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    await user.click(screen.getByTestId('invite-shadow-open'));
    await user.click(screen.getByTestId('invite-shadow-send'));
    await waitFor(() =>
      expect(screen.getByTestId('invite-shadow-sent')).toHaveTextContent('✓ Sent')
    );
    expect(mockInviteShadowUser).toHaveBeenCalledWith('student-1', 'invite@example.com');
  });

  it('offers "Delete profile" only here, behind a confirmation', async () => {
    mockDeleteShadowUser.mockResolvedValue(undefined);
    await renderHeader(shadow(), { canEdit: true });
    await openMenu();
    // Plain clicks, like openMenu: user-event's pointer sequence through the
    // menu and then the dialog's focus trap is what ran past the timeout on
    // loaded CI runners. A Radix menu item selects on click.
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete profile' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(mockDeleteShadowUser).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByTestId('delete-shadow-confirm'));
    await waitFor(() => expect(mockDeleteShadowUser).toHaveBeenCalledWith('student-1'));
    await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/dashboard/users'));
  });

  // The answer of the action for a student with sales; what the database does
  // is pinned in app/dashboard/profile-with-sales-kept.rls.test.ts.
  const deleteWithSales = async (role: Role) => {
    mockDeleteShadowUser.mockResolvedValue({ error: 'has_sales' });
    await renderHeader(shadow(), role);
    await openMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete profile' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByTestId('delete-shadow-confirm'));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This student has recorded sales and cannot be deleted: the payment history has to stay.'
    );
    expect(mockPush).not.toHaveBeenCalled();
    expect(within(dialog).queryByTestId('delete-shadow-confirm')).not.toBeInTheDocument();
    return dialog;
  };

  it('a student with sales is not deleted: the dialog says why and opens archiving', async () => {
    const dialog = await deleteWithSales({ canEdit: true, canEditProfile: true });
    fireEvent.click(within(dialog).getByTestId('delete-shadow-archive'));
    expect(await screen.findByRole('alertdialog', { name: /archive/i })).toBeInTheDocument();
    expect(screen.queryByTestId('delete-shadow-archive')).not.toBeInTheDocument();
  });

  it('offers no archiving to a viewer who cannot archive the student', async () => {
    const dialog = await deleteWithSales({ canEdit: true, canEditProfile: false });
    expect(within(dialog).queryByTestId('delete-shadow-archive')).not.toBeInTheDocument();
    expect(within(dialog).queryByText(/archive/i)).not.toBeInTheDocument();
  });

  it('offers no "Delete profile" for an anonymised profile: it is kept', async () => {
    const anonymised = profile({
      isShadow: true,
      email: 'deleted-student-1@anonymized.invalid',
      fullName: 'Usunięty użytkownik',
    });
    await renderHeader(anonymised, { canEdit: true, canEditProfile: true });
    await openMenu();
    expect(screen.queryByRole('menuitem', { name: 'Delete profile' })).not.toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  it('keeps scheduling reachable from the menu', async () => {
    await renderHeader(shadow(), { canEdit: true });
    await openMenu();
    expect(screen.getByRole('menuitem', { name: 'Schedule lesson' })).toHaveAttribute(
      'href',
      '/dashboard/lessons/new?studentId=student-1'
    );
  });
});
