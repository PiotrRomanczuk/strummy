/** Global 404: the way out depends on whether the visitor is signed in. */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import NotFound from './not-found';

const mockGetUser = jest.fn();

jest.mock('@/lib/getUserWithRolesSSR', () => ({ getUserWithRolesSSR: () => mockGetUser() }));

const links = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'));

describe('NotFound', () => {
  it('sends a signed-out visitor home or to sign-in', async () => {
    mockGetUser.mockResolvedValue({ user: null });
    render(await NotFound());

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page not found');
    expect(links()).toEqual(['/', '/sign-in']);
  });

  it('sends a signed-in user back to the dashboard', async () => {
    mockGetUser.mockResolvedValue({ user: { id: 'u1' } });
    render(await NotFound());

    expect(links()).toEqual(['/dashboard']);
  });
});
