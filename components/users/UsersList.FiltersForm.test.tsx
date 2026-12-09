import { render, screen } from '@testing-library/react';

import { UsersListFiltersForm } from './UsersList.FiltersForm';

jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

const roleOptions = () =>
  Array.from(
    (screen.getByLabelText('filterRoleAriaLabel') as HTMLSelectElement).options,
    (o) => o.value
  );

const tabHref = (tab: string) => screen.getByTestId(`users-tab-${tab}`).getAttribute('href');

describe('UsersListFiltersForm', () => {
  it('offers the role list to an admin, without the unclaimed pseudo-role (it is a tab)', () => {
    render(<UsersListFiltersForm filters={{}} />);
    expect(roleOptions()).toEqual(['', 'student', 'teacher', 'admin']);
  });

  it('has no role list for a teacher', () => {
    render(<UsersListFiltersForm filters={{}} showRoleFilters={false} />);
    expect(screen.queryByLabelText('filterRoleAriaLabel')).toBeNull();
  });

  it('shows the four tabs to an admin and hides "inactive" from a teacher', () => {
    const { unmount } = render(<UsersListFiltersForm filters={{}} />);
    expect(screen.getByTestId('users-tab-inactive')).toBeInTheDocument();
    unmount();
    render(<UsersListFiltersForm filters={{}} showRoleFilters={false} />);
    expect(screen.queryByTestId('users-tab-inactive')).toBeNull();
    expect(screen.getByTestId('users-tab-archived')).toBeInTheDocument();
  });

  it('maps tabs onto the existing URL parameters', () => {
    render(<UsersListFiltersForm filters={{ search: 'ann' }} />);
    expect(tabHref('active')).toBe('/dashboard/users?search=ann');
    expect(tabHref('unclaimed')).toBe('/dashboard/users?search=ann&role=shadow');
    expect(tabHref('inactive')).toBe('/dashboard/users?search=ann&active=false');
    expect(tabHref('archived')).toBe('/dashboard/users?search=ann&studentStatus=archived');
  });

  it('marks the tab selected by the URL and shows the row count on it only', () => {
    render(<UsersListFiltersForm filters={{ role: 'shadow' }} count={2} />);
    expect(screen.getByTestId('users-tab-unclaimed')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByTestId('users-tab-active')).not.toHaveAttribute('aria-current');
    expect(screen.getByTestId('users-tab-unclaimed')).toHaveTextContent('2');
    expect(screen.getByTestId('users-tab-active')).not.toHaveTextContent('2');
  });
});
