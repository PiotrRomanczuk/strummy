/**
 * The root layout wraps every page, /sign-in and the error pages included, so
 * what fails here takes all of them down.
 */
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';

import { AppShell } from '@/components/layout/AppShell';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import RootLayout from './layout';

jest.mock('@/lib/config/dashboard-fonts', () => ({ dashboardFontVariables: 'font-var' }));
jest.mock('@/lib/getUserWithRolesSSR', () => ({
  ...jest.requireActual('@/lib/getUserWithRolesSSR'),
  getUserWithRolesSSR: jest.fn(),
}));

/** The first element of `type` anywhere in a tree of elements that was not rendered. */
function find(node: ReactNode, type: unknown): ReactElement<Record<string, unknown>> | null {
  for (const child of Children.toArray(node)) {
    if (!isValidElement<{ children?: ReactNode }>(child)) continue;
    if (child.type === type) return child as ReactElement<Record<string, unknown>>;
    const inside = find(child.props.children, type);
    if (inside) return inside;
  }
  return null;
}

const shellAround = async (page: ReactNode) => find(await RootLayout({ children: page }), AppShell);

describe('RootLayout', () => {
  it('gives the shell the signed-in person', async () => {
    const user = { id: 'auth-1', email: 'ola@example.com' };
    jest.mocked(getUserWithRolesSSR).mockResolvedValue({
      user,
      profileId: 'profile-1',
      isAdmin: false,
      isTeacher: true,
      isStudent: false,
      isParent: false,
      isDevelopment: false,
    } as never);

    const shell = await shellAround('page');
    expect(shell?.props).toMatchObject({ user, profileId: 'profile-1', isTeacher: true });
  });

  it('still renders the page, without the shell, when the profile cannot be read', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(getUserWithRolesSSR).mockRejectedValue(new Error('profile lookup failed'));

    const shell = await shellAround('page');

    expect(shell?.props).toMatchObject({ user: null, isAdmin: false, children: 'page' });
    expect(JSON.stringify(error.mock.calls.map(String))).toContain('Could not read');
  });

  it("lets Next's own signals through", async () => {
    const redirect = Object.assign(new Error('NEXT_REDIRECT'), {
      digest: 'NEXT_REDIRECT;replace;/sign-in;307;',
    });
    jest.mocked(getUserWithRolesSSR).mockRejectedValue(redirect);

    await expect(RootLayout({ children: 'page' })).rejects.toBe(redirect);
  });
});
