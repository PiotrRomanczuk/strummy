/**
 * @jest-environment node
 *
 * Edge cases of verifyCronSecret (basic cases: cron-auth.test.ts). The secret
 * is built at run time so no secret-shaped literal reaches the repo. The real
 * NextResponse is used (jest.setup.js mocks it) so the body can be read.
 */
import { verifyCronSecret } from './cron-auth';

jest.unmock('next/server');

const SECRET = ['fixture', 'cron', 'x'.repeat(24)].join('-');

function requestWith(...authorization: string[]): Request {
  const headers = new Headers();
  authorization.forEach((value) => headers.append('authorization', value));
  return new Request('http://localhost/api/cron/dispatcher', { headers });
}

describe('verifyCronSecret — edge cases', () => {
  const original = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = SECRET;
  });

  afterAll(() => {
    process.env.CRON_SECRET = original;
  });

  it('treats an empty CRON_SECRET as not configured, even for an empty bearer', () => {
    process.env.CRON_SECRET = '';

    expect(verifyCronSecret(requestWith('Bearer '))?.status).toBe(500);
  });

  it.each([
    ['a lower-case scheme', () => `bearer ${SECRET}`],
    ['two spaces after Bearer', () => `Bearer  ${SECRET}`],
    [
      'the right bearer followed by 100 000 characters',
      () => `Bearer ${SECRET}${'x'.repeat(100_000)}`,
    ],
  ])('returns 401 for %s', (_label, header) => {
    expect(verifyCronSecret(requestWith(header()))?.status).toBe(401);
  });

  it('returns 401 when the right bearer is sent twice (headers are joined)', () => {
    expect(verifyCronSecret(requestWith(`Bearer ${SECRET}`, `Bearer ${SECRET}`))?.status).toBe(401);
  });

  it('never echoes the configured or the presented secret', async () => {
    const presented = `${SECRET.slice(0, -1)}y`;
    const refused = verifyCronSecret(requestWith(`Bearer ${presented}`));
    process.env.CRON_SECRET = '';
    const misconfigured = verifyCronSecret(requestWith(`Bearer ${SECRET}`));

    const bodies = `${await refused?.text()} ${await misconfigured?.text()}`;
    expect(refused?.status).toBe(401);
    expect(bodies).not.toContain(SECRET);
    expect(bodies).not.toContain(presented);
  });
});
