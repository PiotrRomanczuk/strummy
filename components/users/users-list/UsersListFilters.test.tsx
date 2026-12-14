import { render, screen } from '@testing-library/react';

import { UsersListFilters } from './UsersListFilters';

jest.mock('next-intl', () => ({ useTranslations: () => (key: string) => key }));
jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));

const roleOptions = () =>
  Array.from(
    (screen.getByLabelText('filterRoleAriaLabel') as HTMLSelectElement).options,
    (o) => o.value
  );

const tab = (name: string) => screen.getByRole('button', { name: new RegExp(`^tab\\.${name}`) });
const tabHref = (name: string) => tab(name).getAttribute('href');

describe('UsersListFilters', () => {
  it('offers the role list to an admin, without the unclaimed pseudo-role (it is a tab)', () => {
    render(<UsersListFilters filters={{}} />);
    expect(roleOptions()).toEqual(['', 'student', 'teacher', 'admin']);
  });

  it('has no role list for a teacher', () => {
    render(<UsersListFilters filters={{}} showRoleFilters={false} />);
    expect(screen.queryByLabelText('filterRoleAriaLabel')).toBeNull();
  });

  it('shows the four tabs to an admin and hides "inactive" from a teacher', () => {
    const { unmount } = render(<UsersListFilters filters={{}} />);
    expect(tab('inactive')).toBeInTheDocument();
    unmount();
    render(<UsersListFilters filters={{}} showRoleFilters={false} />);
    expect(screen.queryByRole('button', { name: /^tab\.inactive/ })).toBeNull();
    expect(tab('archived')).toBeInTheDocument();
  });

  it('maps tabs onto the existing URL parameters', () => {
    render(<UsersListFilters filters={{ search: 'ann' }} />);
    expect(tabHref('active')).toBe('/dashboard/users?search=ann');
    expect(tabHref('unclaimed')).toBe('/dashboard/users?search=ann&role=shadow');
    expect(tabHref('inactive')).toBe('/dashboard/users?search=ann&active=false');
    expect(tabHref('archived')).toBe('/dashboard/users?search=ann&studentStatus=archived');
  });

  it('marks the tab selected by the URL and shows the row count on it only', () => {
    render(<UsersListFilters filters={{ role: 'shadow' }} count={2} />);
    expect(tab('unclaimed')).toHaveAttribute('aria-pressed', 'true');
    expect(tab('active')).toHaveAttribute('aria-pressed', 'false');
    expect(tab('unclaimed')).toHaveTextContent('2');
    expect(tab('active')).not.toHaveTextContent('2');
  });
});
