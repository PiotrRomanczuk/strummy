/**
 * @jest-environment node
 */
import { GET } from './route';

// jest.setup.js stubs next/server; this test needs real redirects and Set-Cookie headers.
jest.mock('next/server', () => jest.requireActual('next/server'));

const mockAuth = jest.fn();
jest.mock('@/lib/auth/withApiAuth', () => ({
  withApiAuth: (
    request: Request,
    options: { requiredRole?: string },
    handler: () => Promise<Response>
  ) => mockAuth(request, options, handler),
}));

const originalEnv = process.env;
const authorize = () => GET(new Request('https://strummy.test/api/spotify/authorize'));

describe('GET /api/spotify/authorize', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.mockImplementation((_request, _options, handler) => handler());
    process.env = {
      ...originalEnv,
      SPOTIFY_CLIENT_ID: 'cid',
      SPOTIFY_REDIRECT_URI: 'https://strummy.test/api/spotify/callback',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('is gated to the admin role', async () => {
    await authorize();

    expect(mockAuth.mock.calls[0][1]).toEqual({ requiredRole: 'admin' });
  });

  it('sends a random state to Spotify and keeps the same value in an httpOnly cookie', async () => {
    const first = await authorize();
    const second = await authorize();

    const sent = new URL(first.headers.get('location') as string).searchParams.get('state');
    const cookie = first.cookies.get('spotify_oauth_state');
    expect(sent).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(cookie?.value).toBe(sent);
    expect(first.headers.get('set-cookie')).toMatch(/HttpOnly/i);
    expect(first.headers.get('set-cookie')).toMatch(/Path=\/api\/spotify\/callback/i);
    expect(second.cookies.get('spotify_oauth_state')?.value).not.toBe(sent);
  });

  it('answers 500 without the Spotify configuration and sets no cookie', async () => {
    delete process.env.SPOTIFY_CLIENT_ID;

    const res = await authorize();

    expect(res.status).toBe(500);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
});
