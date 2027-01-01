/**
 * @jest-environment node
 *
 * Google API clients carry a request timeout (gaxios has none by default).
 */
import { google } from 'googleapis';
import { GOOGLE_REQUEST_TIMEOUT_MS, GOOGLE_TRANSPORTER_OPTIONS } from './google-http-timeout';

describe('Google request timeout', () => {
  it('reaches the transporter of a real OAuth2 client (calendar, drive, token refresh)', () => {
    const client = new google.auth.OAuth2({
      clientId: 'id',
      clientSecret: 'secret',
      redirectUri: 'http://localhost/cb',
      transporterOptions: GOOGLE_TRANSPORTER_OPTIONS,
    });

    expect(client.transporter.defaults?.timeout).toBe(GOOGLE_REQUEST_TIMEOUT_MS);
  });

  it('is applied by getGoogleOAuth2Client', async () => {
    process.env.GOOGLE_CLIENT_ID = 'id';
    process.env.GOOGLE_CLIENT_SECRET = 'secret';
    process.env.GOOGLE_REDIRECT_URI = 'http://localhost/cb';
    const { getGoogleOAuth2Client } = await import('./google');

    expect(getGoogleOAuth2Client().transporter.defaults?.timeout).toBe(GOOGLE_REQUEST_TIMEOUT_MS);
  });
});
