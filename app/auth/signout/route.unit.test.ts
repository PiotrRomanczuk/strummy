/**
 * @jest-environment node
 *
 * GET /auth/signout when signing out does not work: the person still leaves for
 * the sign-in page. Signing out itself is tested on the real auth server in
 * `route.rls.test.ts` and `route.one-browser.rls.test.ts`.
 */
import { signOutServer } from '@/lib/auth/session';
import { GET } from './route';

jest.mock('next/server', () => jest.requireActual('next/server'));
jest.mock('@/lib/auth/session', () => ({ signOutServer: jest.fn() }));

describe('GET /auth/signout when signing out fails', () => {
  it.each([
    [
      'the auth server answers with an error',
      async () => ({ error: { message: 'session_not_found', status: 403 } }),
    ],
    [
      'signing out throws',
      async () => {
        throw new Error('fetch failed');
      },
    ],
  ])('redirects to /sign-in with 303 when %s', async (_label, failure) => {
    jest.mocked(signOutServer).mockImplementation(failure);

    const response = await GET(new Request('http://localhost:3000/auth/signout'));

    expect(signOutServer).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('http://localhost:3000/sign-in');
  });
});
