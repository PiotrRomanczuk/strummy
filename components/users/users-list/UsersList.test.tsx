import { render, screen, within } from '@testing-library/react';

import type { UserListRow } from '@/lib/services/users-list-queries';
import { UsersList } from './UsersList';

jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
jest.mock('next-intl/server', () => ({
  getTranslations: async () => (key: string) => key,
  getLocale: async () => 'pl',
}));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@/app/dashboard/actions', () => ({
  inviteUser: jest.fn(),
  inviteShadowUser: jest.fn(),
  sendUserInvite: jest.fn(),
}));
jest.mock('../ShadowBadge', () => ({ ShadowBadge: () => <span>shadowBadgeLabel</span> }));

const row = (over: Partial<UserListRow>): UserListRow => ({
  id: 'u1',
  fullName: 'Ann Lee',
  email: 'ann@example.com',
  isAdmin: false,
  isTeacher: false,
  isStudent: true,
  isShadow: false,
  isActive: true,
  inviteEmail: null,
  studentStatus: 'active',
  createdAt: '2026-01-01T00:00:00Z',
  hasSignedIn: true,
  ...over,
});

const FOUR = [
  row({ id: 'a', fullName: 'Active One' }),
  row({ id: 'b', fullName: 'Invited One', hasSignedIn: false }),
  row({
    id: 'c',
    fullName: 'Shadow One',
    isShadow: true,
    hasSignedIn: false,
    inviteEmail: 's@e.com',
  }),
  row({ id: 'd', fullName: 'Off One', isActive: false }),
];

const renderList = async (p: Parameters<typeof UsersList>[0]) => render(await UsersList(p));
const rowOf = (name: string) => screen.getByText(name).closest('.ui-row') as HTMLElement;

describe('UsersList', () => {
  it('shows the account state of all four cases', async () => {
    await renderList({ rows: FOUR, filters: {}, isAdmin: false });
    const state = (n: string) =>
      rowOf(n).querySelector('[data-account]')?.getAttribute('data-account');
    expect(state('Active One')).toBe('active');
    expect(state('Invited One')).toBe('invited');
    expect(state('Shadow One')).toBe('none');
    expect(state('Off One')).toBe('deactivated');
  });

  it('keeps the invite buttons: invite for shadow, resend for invited, none for the rest', async () => {
    await renderList({ rows: FOUR, filters: {}, isAdmin: false });
    expect(within(rowOf('Shadow One')).getByText('inviteInlineButtonLabel')).toBeInTheDocument();
    expect(
      within(rowOf('Invited One')).getByText('inviteInlineResendButtonLabel')
    ).toBeInTheDocument();
    expect(within(rowOf('Active One')).queryByRole('button')).toBeNull();
  });

  it('shows "Edytuj →", roles column and teacher invite to an admin only', async () => {
    const { unmount } = await renderList({ rows: FOUR, filters: {}, isAdmin: true });
    expect(within(rowOf('Active One')).getByText('listEditLink')).toBeInTheDocument();
    expect(screen.getByText('colRoles')).toBeInTheDocument();
    expect(screen.getByTestId('invite-teacher-open')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('listTitle');
    unmount();

    await renderList({ rows: FOUR, filters: {}, isAdmin: false });
    expect(screen.queryByText('listEditLink')).toBeNull();
    expect(screen.queryByText('colRoles')).toBeNull();
    expect(screen.queryByTestId('invite-teacher-open')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('listTitleStudents');
  });

  it('empty list without filters invites to add the first student', async () => {
    await renderList({ rows: [], filters: {}, isAdmin: false });
    expect(screen.getByText('emptyFirstTitle')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'listNewStudentButton' })).toHaveLength(2);
    expect(screen.queryByText('emptyFilteredTitle')).toBeNull();
  });

  it('empty list with a filter offers to clear filters', async () => {
    await renderList({ rows: [], filters: { search: 'kowalsky' }, isAdmin: false });
    expect(screen.getByText('emptyFilteredTitle')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'clearFilters' })).toBeInTheDocument();
  });

  it('puts the short "+ Nowy" on the title line for phones and keeps the full button', async () => {
    await renderList({ rows: FOUR, filters: {}, isAdmin: false });
    expect(screen.getByRole('link', { name: 'listNewShort' })).toHaveAttribute(
      'href',
      '/dashboard/users/new'
    );
    expect(screen.getByRole('link', { name: 'listNewStudentButton' })).toBeInTheDocument();
  });

  it('gives every row its phone line', async () => {
    await renderList({ rows: FOUR, filters: {}, isAdmin: false });
    const line = (n: string) =>
      rowOf(n).querySelector('[data-phone-line]')?.getAttribute('data-phone-line');
    expect(line('Active One')).toBe('active');
    expect(line('Shadow One')).toBe('none');
  });
});
