/**
 * @jest-environment node
 *
 * The part of lib/google.ts that needs neither a database nor Google: the client
 * of this app and the consent address, built by the real Google library. Saved
 * tokens and every calendar call: lib/google.calendar.rls.test.ts.
 */
import { getGoogleAuthUrl, getGoogleOAuth2Client } from './google';

const CALLBACK = 'http://localhost:3000/api/oauth2/callback';

describe('the Google client of this app', () => {
  const saved = process.env;

  beforeEach(() => {
    process.env = {
      ...saved,
      GOOGLE_CLIENT_ID: 'mock-client-id',
      GOOGLE_CLIENT_SECRET: 'mock-client-secret',
      GOOGLE_REDIRECT_URI: CALLBACK,
    };
  });
  afterAll(() => {
    process.env = saved;
  });

  describe('getGoogleOAuth2Client', () => {
    it('carries the credentials of the app and gives up on a request after 30 seconds', () => {
      const client = getGoogleOAuth2Client();

      expect(client).toMatchObject({
        _clientId: 'mock-client-id',
        _clientSecret: 'mock-client-secret',
        redirectUri: CALLBACK,
      });
      expect(client.transporter.defaults).toMatchObject({ timeout: 30_000 });
    });

    it.each(['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI'])(
      'refuses to work without %s',
      (name) => {
        delete process.env[name];
        expect(() => getGoogleOAuth2Client()).toThrow('Missing Google OAuth2 credentials');
      }
    );
  });

  describe('getGoogleAuthUrl', () => {
    const consent = (redirectUri?: string) => {
      const url = new URL(getGoogleAuthUrl({ state: 'state-123', redirectUri }));
      return { host: url.host, ...Object.fromEntries(url.searchParams) };
    };

    it('asks for the calendar, the address and the app’s own Drive files, and nothing more', () => {
      const scopes = (consent() as Record<string, string>).scope.split(' ');

      expect(scopes.sort()).toEqual([
        'https://www.googleapis.com/auth/calendar',
        'https://www.googleapis.com/auth/drive.file',
        'https://www.googleapis.com/auth/userinfo.email',
      ]);
    });

    it('asks every time for access that outlives the visit, and carries the state', () => {
      expect(consent()).toMatchObject({
        host: 'accounts.google.com',
        client_id: 'mock-client-id',
        redirect_uri: CALLBACK,
        access_type: 'offline',
        prompt: 'consent',
        state: 'state-123',
      });
    });

    it('returns to the address the caller names', () => {
      const other = 'https://app.example.test/api/oauth2/callback';
      expect(consent(other)).toMatchObject({ redirect_uri: other });
    });
  });
});
